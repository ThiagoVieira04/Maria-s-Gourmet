import { newDb } from "pg-mem";
import { describe, expect, it } from "vitest";
import { applyDataMigrations, createDbFromPool, migrate, seedDatabase, type Db, type PgPoolLike } from "./db";
import { createRateLimiter } from "./rate-limit";

async function freshDb(): Promise<Db> {
  const memory = newDb();
  const adapter = memory.adapters.createPg();
  const pool = new adapter.Pool();
  const db = createDbFromPool(pool as unknown as PgPoolLike);
  await migrate(db, { enableRls: false });
  return db;
}

describe("seed do administrador", () => {
  it("recusa criar o admin sem ADMIN_PASSWORD configurada", async () => {
    const db = await freshDb();
    try {
      await expect(
        seedDatabase(db, { adminName: "Teste", adminEmail: "teste@mariasgourmet.com.br", adminPassword: "" }),
      ).rejects.toThrow(/ADMIN_PASSWORD/);
      const count = await db.get<{ count: number | string }>("SELECT COUNT(*) AS count FROM admin_users");
      expect(Number(count?.count ?? 0)).toBe(0);
    } finally {
      await db.close();
    }
  });

  it("recusa senha fraca no seed", async () => {
    const db = await freshDb();
    try {
      await expect(
        seedDatabase(db, { adminName: "Teste", adminEmail: "teste@mariasgourmet.com.br", adminPassword: "curta123" }),
      ).rejects.toThrow(/ADMIN_PASSWORD inválida/);
    } finally {
      await db.close();
    }
  });

  it("aceita senha forte e cria o admin", async () => {
    const db = await freshDb();
    try {
      await seedDatabase(db, {
        adminName: "Teste",
        adminEmail: "teste@mariasgourmet.com.br",
        adminPassword: "SenhaForte123",
      });
      const count = await db.get<{ count: number | string }>("SELECT COUNT(*) AS count FROM admin_users");
      expect(Number(count?.count ?? 0)).toBe(1);
    } finally {
      await db.close();
    }
  });
});

describe("rate limiter persistido no banco", () => {
  it("bloqueia ao ultrapassar o limite e reinicia após a janela", async () => {
    const db = await freshDb();
    try {
      const limiter = createRateLimiter(db, true);
      expect(await limiter.consume("login:1.2.3.4", 2, 60_000)).toBe(true);
      expect(await limiter.consume("login:1.2.3.4", 2, 60_000)).toBe(true);
      expect(await limiter.consume("login:1.2.3.4", 2, 60_000)).toBe(false);
      expect(await limiter.consume("login:5.6.7.8", 2, 60_000)).toBe(true);

      const stored = await db.get<{ count: number | string }>(
        "SELECT count FROM rate_limits WHERE key = ?",
        ["login:1.2.3.4"],
      );
      expect(Number(stored?.count ?? 0)).toBe(3);

      const past = new Date(Date.now() - 1000).toISOString();
      await db.run("UPDATE rate_limits SET reset_at = ? WHERE key = ?", [past, "login:1.2.3.4"]);
      expect(await limiter.consume("login:1.2.3.4", 2, 60_000)).toBe(true);
    } finally {
      await db.close();
    }
  });

  it("quando desabilitado, permite sempre", async () => {
    const db = await freshDb();
    try {
      const limiter = createRateLimiter(db, false);
      for (let i = 0; i < 5; i += 1) {
        expect(await limiter.consume("qualquer", 1, 60_000)).toBe(true);
      }
    } finally {
      await db.close();
    }
  });
});

describe("migração do cardápio", () => {
  it("troca os produtos antigos pelos pratos atuais e não sobrescreve edições posteriores", async () => {
    const db = await freshDb();
    try {
      const now = new Date().toISOString();
      const category = await db.get<{ id: number }>(
        "INSERT INTO categories (name, slug, description, sort_order, active, created_at, updated_at) VALUES ('Quentinhas', 'quentinhas', '', 1, TRUE, ?, ?) RETURNING id",
        [now, now],
      );
      if (!category) throw new Error("Categoria de teste não criada");
      const legacyNames = [
        "Quentinha Acebolada",
        "Quentinha de Frango Grelhado",
        "Quentinha de Costela",
        "Quentinha à Parmegiana",
        "Quentinha Vegetariana",
      ];
      for (let index = 0; index < legacyNames.length; index += 1) {
        await db.run(
          `INSERT INTO products (category_id, name, description, price_cents, image_url, includes, active, available, featured, sort_order, created_at, updated_at)
           VALUES (?, ?, '', 1200, '/images/antiga.jpg', '', TRUE, TRUE, TRUE, ?, ?, ?)`,
          [category.id, legacyNames[index], index + 1, now, now],
        );
      }

      await applyDataMigrations(db);
      const migrated = await db.all<{ name: string; image_url: string; price_cents: number }>(
        "SELECT name, image_url, price_cents FROM products ORDER BY sort_order",
      );
      expect(migrated.map((item) => item.name)).toEqual([
        "Quentinha de Carne Assada",
        "Quentinha de Frango Empanado",
        "Quentinha de Costelinha Suína",
        "Quentinha de Costela com Batata",
        "Quentinha com Feijão Mexicano",
      ]);
      expect(migrated.map((item) => item.image_url)).toEqual([
        "/images/quentinha-carne-assada.jpg",
        "/images/quentinha-frango-empanado.jpg",
        "/images/quentinha-costelinha-suina.jpg",
        "/images/quentinha-costela-com-batata.jpg",
        "/images/quentinha-feijao-mexicano.jpg",
      ]);
      expect(migrated.every((item) => item.price_cents === 1200)).toBe(true);

      await db.run("UPDATE products SET name = ? WHERE name = ?", [
        "Quentinha de Carne Assada da Casa",
        "Quentinha de Carne Assada",
      ]);
      await applyDataMigrations(db);
      const edited = await db.get<{ name: string }>("SELECT name FROM products ORDER BY sort_order LIMIT 1");
      expect(edited?.name).toBe("Quentinha de Carne Assada da Casa");
    } finally {
      await db.close();
    }
  });
});
