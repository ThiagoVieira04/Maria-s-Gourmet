import type { Db } from "./db";

type MemoryBucket = { count: number; resetAt: number };

export interface RateLimiter {
  /** Registra uma tentativa e devolve `true` enquanto estiver dentro do limite. */
  consume(key: string, limit: number, windowMs: number): Promise<boolean>;
}

/**
 * Rate limiter com contador no PostgreSQL (compartilhado entre instâncias serverless/cold starts).
 * Se o banco falhar, usa um fallback em memória para não derrubar o login/pedidos.
 */
export function createRateLimiter(db: Db, enabled: boolean): RateLimiter {
  const memory = new Map<string, MemoryBucket>();
  let lastCleanup = 0;

  const consumeInMemory = (key: string, limit: number, windowMs: number, now: number): boolean => {
    const current = memory.get(key);
    if (!current || current.resetAt <= now) {
      memory.set(key, { count: 1, resetAt: now + windowMs });
      if (memory.size > 5000) {
        for (const [bucketKey, bucket] of memory) {
          if (bucket.resetAt <= now) memory.delete(bucketKey);
        }
      }
      return true;
    }
    current.count += 1;
    return current.count <= limit;
  };

  return {
    async consume(key: string, limit: number, windowMs: number): Promise<boolean> {
      if (!enabled) return true;
      const now = Date.now();
      const nowIso = new Date(now).toISOString();
      const resetAtIso = new Date(now + windowMs).toISOString();
      try {
        const row = await db.get<{ count: number | string }>(
          `INSERT INTO rate_limits (key, count, reset_at) VALUES (?, 1, ?)
           ON CONFLICT (key) DO UPDATE SET
             count = CASE WHEN rate_limits.reset_at <= ? THEN 1 ELSE rate_limits.count + 1 END,
             reset_at = CASE WHEN rate_limits.reset_at <= ? THEN ? ELSE rate_limits.reset_at END
           RETURNING count`,
          [key, resetAtIso, nowIso, nowIso, resetAtIso],
        );
        if (now - lastCleanup > 60_000) {
          lastCleanup = now;
          // Limpeza oportunista dos buckets expirados (não bloqueia a resposta).
          void db.run("DELETE FROM rate_limits WHERE reset_at <= ?", [nowIso]).catch(() => undefined);
        }
        return Number(row?.count ?? 1) <= limit;
      } catch (error) {
        console.error("[rate-limit] falha ao consultar o banco; usando fallback em memória:", (error as Error).message);
        return consumeInMemory(key, limit, windowMs, now);
      }
    },
  };
}
