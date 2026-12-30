import crypto from "node:crypto";
import pg from "pg";
import { config, validateAdminPasswordStrength } from "./config";
import { DEFAULT_SETTINGS, SEED_CATEGORIES, SEED_PRODUCTS, SEED_ZONES } from "./seed";

const { Pool } = pg;

type QueryResult = { rows: unknown[]; rowCount: number | null };

export type QueryExecutor = (sql: string, params?: unknown[]) => Promise<QueryResult>;

export interface PgClientLike {
  query(sql: string, params?: unknown[]): Promise<QueryResult>;
  release?: () => void;
}

export interface PgPoolLike {
  query(sql: string, params?: unknown[]): Promise<QueryResult>;
  connect(): Promise<PgClientLike>;
  end(): Promise<void>;
}

export interface Db {
  all<T>(sql: string, params?: unknown[]): Promise<T[]>;
  get<T>(sql: string, params?: unknown[]): Promise<T | null>;
  run(sql: string, params?: unknown[]): Promise<number>;
  exec(sql: string): Promise<void>;
  tx<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS admin_users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS seed_state (
  id INTEGER PRIMARY KEY CHECK (id = 1)
);
CREATE TABLE IF NOT EXISTS app_migrations (
  id TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS categories (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  promo_price_cents INTEGER CHECK (promo_price_cents IS NULL OR promo_price_cents >= 0),
  image_url TEXT,
  includes TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  available BOOLEAN NOT NULL DEFAULT TRUE,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE TABLE IF NOT EXISTS option_groups (
  id SERIAL PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  min_selected INTEGER NOT NULL DEFAULT 0,
  max_selected INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS options (
  id SERIAL PRIMARY KEY,
  group_id INTEGER NOT NULL REFERENCES option_groups(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price_cents INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS delivery_zones (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  fee_cents INTEGER NOT NULL DEFAULT 0,
  eta_min_minutes INTEGER NOT NULL DEFAULT 40,
  eta_max_minutes INTEGER NOT NULL DEFAULT 60,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS orders (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  public_token TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  fulfillment TEXT NOT NULL CHECK (fulfillment IN ('delivery','pickup')),
  address_json TEXT,
  zone_id INTEGER REFERENCES delivery_zones(id) ON DELETE SET NULL,
  zone_name TEXT,
  delivery_fee_cents INTEGER NOT NULL DEFAULT 0,
  subtotal_cents INTEGER NOT NULL,
  total_cents INTEGER NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('pix','cash','card')),
  payment_status TEXT NOT NULL CHECK (payment_status IN ('pending','review','paid')),
  change_for_cents INTEGER,
  card_type TEXT,
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL,
  pix_txid TEXT,
  pix_payload TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  paid_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE TABLE IF NOT EXISTS order_items (
  id SERIAL PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  image_url TEXT,
  unit_price_cents INTEGER NOT NULL,
  quantity INTEGER NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  options_json TEXT NOT NULL DEFAULT '[]',
  line_total_cents INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
CREATE TABLE IF NOT EXISTS order_status_history (
  id SERIAL PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_order_history_order ON order_status_history(order_id);
CREATE TABLE IF NOT EXISTS uploads (
  filename TEXT PRIMARY KEY,
  mime_type TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  reset_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rate_limits_reset_at ON rate_limits(reset_at);
`;

/** RLS sem políticas: bloqueia o acesso via Data API (anon/authenticated); o servidor usa a conexão Postgres. */
const RLS_SQL = `
ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE seed_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_migrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE option_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE options ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE uploads ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;
`;

const DROP_SQL = `
DROP TABLE IF EXISTS rate_limits CASCADE;
DROP TABLE IF EXISTS app_migrations CASCADE;
DROP TABLE IF EXISTS uploads CASCADE;
DROP TABLE IF EXISTS order_status_history CASCADE;
DROP TABLE IF EXISTS order_items CASCADE;
DROP TABLE IF EXISTS orders CASCADE;
DROP TABLE IF EXISTS options CASCADE;
DROP TABLE IF EXISTS option_groups CASCADE;
DROP TABLE IF EXISTS products CASCADE;
DROP TABLE IF EXISTS delivery_zones CASCADE;
DROP TABLE IF EXISTS sessions CASCADE;
DROP TABLE IF EXISTS admin_users CASCADE;
DROP TABLE IF EXISTS settings CASCADE;
DROP TABLE IF EXISTS seed_state CASCADE;
`;

/** Converte os placeholders `?` para `$1, $2...` do PostgreSQL, ignorando `?` dentro de strings. */
export function toPgPlaceholders(sql: string): string {
  let index = 0;
  let inString = false;
  let output = "";
  for (let i = 0; i < sql.length; i += 1) {
    const char = sql[i];
    if (char === "'") {
      output += char;
      if (inString && sql[i + 1] === "'") {
        output += sql[i + 1];
        i += 1;
      } else {
        inString = !inString;
      }
      continue;
    }
    if (char === "?" && !inString) {
      index += 1;
      output += `$${index}`;
      continue;
    }
    output += char;
  }
  return output;
}

function splitSqlStatements(sql: string): string[] {
  return sql
    .split(";")
    .map((statement) => statement.trim())
    .filter(Boolean);
}

function makeDb(executor: QueryExecutor, close: () => Promise<void>): Db {
  const db: Db = {
    async all<T>(sql: string, params: unknown[] = []) {
      const result = await executor(sql, params);
      return result.rows as T[];
    },
    async get<T>(sql: string, params: unknown[] = []) {
      const result = await executor(sql, params);
      return (result.rows[0] as T | undefined) ?? null;
    },
    async run(sql: string, params: unknown[] = []) {
      const result = await executor(sql, params);
      return result.rowCount ?? 0;
    },
    async exec(sql: string) {
      for (const statement of splitSqlStatements(sql)) {
        await executor(statement);
      }
    },
    async tx() {
      throw new Error("Transações aninhadas não são suportadas.");
    },
    close,
  };
  return db;
}

/** Cria a abstração de banco em cima de um pool compatível com `pg` (usado também nos testes com pg-mem). */
export function createDbFromPool(pool: PgPoolLike): Db {
  const db = makeDb((sql, params) => pool.query(toPgPlaceholders(sql), params), async () => {
    await pool.end();
  });

  db.tx = async <T>(fn: (tx: Db) => Promise<T>): Promise<T> => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const txDb = makeDb((sql, params) => client.query(toPgPlaceholders(sql), params), async () => {});
      const result = await fn(txDb);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // Conexão já encerrada.
      }
      throw error;
    } finally {
      client.release?.();
    }
  };

  return db;
}

const TRANSIENT_DDL_CODES = new Set(["23505", "42P07", "42710", "40P01"]);

/**
 * Em ambiente serverless, dois cold starts podem rodar o schema ao mesmo tempo.
 * `CREATE ... IF NOT EXISTS` concorrente pode falhar com erro transitório no catálogo do Postgres;
 * nesse caso aguardamos e repetimos (as instruções são idempotentes).
 */
async function execSchemaWithRetry(db: Db, sql: string): Promise<void> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await db.exec(sql);
      return;
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (attempt >= 4 || !code || !TRANSIENT_DDL_CODES.has(code)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 120 * (attempt + 1)));
    }
  }
}

export async function migrate(db: Db, options: { enableRls?: boolean } = {}): Promise<void> {
  await execSchemaWithRetry(db, SCHEMA_SQL);
  if (options.enableRls !== false) {
    await execSchemaWithRetry(db, RLS_SQL);
  }
}

/**
 * Migrações de dados aplicadas uma única vez por banco (idempotentes).
 * A primeira troca o cardápio de demonstração antigo pelo cardápio atual das quentinhas,
 * sem apagar pedidos nem alterar produtos que já tenham sido renomeados no painel.
 */
export async function applyDataMigrations(db: Db): Promise<void> {
  const migrationId = "2026-12-28-cardapio-audio-v1";
  const alreadyApplied = await db.get<{ id: string }>("SELECT id FROM app_migrations WHERE id = ?", [migrationId]);
  if (alreadyApplied) return;

  const legacyNames = [
    "Quentinha Acebolada",
    "Quentinha de Frango Grelhado",
    "Quentinha de Costela",
    "Quentinha à Parmegiana",
    "Quentinha Vegetariana",
  ];
  const now = nowIso();

  await db.tx(async (tx) => {
    const concurrent = await tx.get<{ id: string }>("SELECT id FROM app_migrations WHERE id = ?", [migrationId]);
    if (concurrent) return;
    for (let index = 0; index < legacyNames.length; index += 1) {
      const oldName = legacyNames[index];
      const product = SEED_PRODUCTS[index];
      if (!oldName || !product) continue;
      await tx.run(
        `UPDATE products
            SET name = ?, description = ?, price_cents = ?, promo_price_cents = ?, image_url = ?, includes = ?,
                active = TRUE, available = TRUE, featured = ?, sort_order = ?, updated_at = ?
          WHERE name = ?`,
        [
          product.name,
          product.description,
          product.priceCents,
          product.promoPriceCents ?? null,
          product.imageUrl,
          product.includes,
          Boolean(product.featured),
          product.sortOrder,
          now,
          oldName,
        ],
      );
    }
    await tx.run("INSERT INTO app_migrations (id, applied_at) VALUES (?, ?) ON CONFLICT (id) DO NOTHING", [migrationId, now]);
  });
}

export async function openDatabase(connectionString = config.databaseUrl): Promise<Db> {
  if (!connectionString) {
    throw new Error("DATABASE_URL não configurada. Defina a URL do PostgreSQL/Supabase antes de iniciar o servidor.");
  }
  const isLocal = /localhost|127\.0\.0\.1/.test(connectionString);
  const pool = new Pool({
    connectionString,
    ssl: isLocal ? undefined : { rejectUnauthorized: false },
    max: 3,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  });
  pool.on("error", (error) => console.error("[postgres] erro inesperado no pool:", error.message));
  const db = createDbFromPool(pool as unknown as PgPoolLike);
  await migrate(db);
  await applyDataMigrations(db);
  return db;
}

/** Apaga todas as tabelas e recria o schema (use apenas em ambiente de demonstração/teste). */
export async function resetDatabase(db: Db): Promise<void> {
  await db.exec(DROP_SQL);
  await migrate(db);
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function generateToken(bytes = 24): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, expectedHex] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !expectedHex) return false;
  const expected = Buffer.from(expectedHex, "hex");
  const actual = crypto.scryptSync(password, salt, expected.length);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "categoria";
}

export interface SeedOptions {
  adminName?: string;
  /** Usuário (ou e-mail) de login do admin. */
  adminLogin?: string;
  adminPassword?: string;
}

export async function seedDatabase(db: Db, options: SeedOptions = {}): Promise<void> {
  const now = nowIso();

  // A linha em seed_state funciona como trava: o primeiro cold start a inserir é quem semeia;
  // os concorrentes ficam bloqueados no INSERT ... ON CONFLICT e, após o commit, não fazem nada.
  // Se o seed falhar, a transação é revertida e o próximo tenta novamente.
  await db.tx(async (tx) => {
    const claim = await tx.get<{ id: number }>(
      "INSERT INTO seed_state (id) VALUES (1) ON CONFLICT (id) DO NOTHING RETURNING id",
    );
    if (!claim) return;

    const settingsRow = await tx.get<{ count: number | string }>("SELECT COUNT(*) AS count FROM settings");
    if (Number(settingsRow?.count ?? 0) === 0) {
      await tx.run("INSERT INTO settings (id, data, updated_at) VALUES (1, ?, ?)", [JSON.stringify(DEFAULT_SETTINGS), now]);
    }

    const categoryRow = await tx.get<{ count: number | string }>("SELECT COUNT(*) AS count FROM categories");
    if (Number(categoryRow?.count ?? 0) === 0) {
      const categoryIds = new Map<string, number>();
      for (const category of SEED_CATEGORIES) {
        const inserted = await tx.get<{ id: number }>(
          "INSERT INTO categories (name, slug, description, sort_order, active, created_at, updated_at) VALUES (?, ?, ?, ?, TRUE, ?, ?) RETURNING id",
          [category.name, category.slug, category.description, category.sortOrder, now, now],
        );
        if (!inserted) throw new Error(`Categoria não criada no seed: ${category.slug}`);
        categoryIds.set(category.slug, inserted.id);
      }
      for (const product of SEED_PRODUCTS) {
        const categoryId = categoryIds.get(product.categorySlug);
        if (!categoryId) throw new Error(`Categoria não encontrada no seed: ${product.categorySlug}`);
        await tx.run(
          `INSERT INTO products
            (category_id, name, description, price_cents, promo_price_cents, image_url, includes, active, available, featured, sort_order, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, TRUE, ?, ?, ?, ?, ?)`,
          [
            categoryId,
            product.name,
            product.description,
            product.priceCents,
            product.promoPriceCents ?? null,
            product.imageUrl,
            product.includes,
            product.available !== false,
            Boolean(product.featured),
            product.sortOrder,
            now,
            now,
          ],
        );
      }
      for (const zone of SEED_ZONES) {
        await tx.run(
          "INSERT INTO delivery_zones (name, fee_cents, eta_min_minutes, eta_max_minutes, active, sort_order) VALUES (?, ?, ?, ?, TRUE, ?)",
          [zone.name, zone.feeCents, zone.etaMinMinutes, zone.etaMaxMinutes, zone.sortOrder],
        );
      }
    }

    const adminRow = await tx.get<{ count: number | string }>("SELECT COUNT(*) AS count FROM admin_users");
    if (Number(adminRow?.count ?? 0) === 0) {
      const login = (options.adminLogin ?? config.adminLogin).trim().toLowerCase();
      const password = options.adminPassword ?? config.adminPassword;
      const name = options.adminName ?? config.adminName;
      if (!password) {
        throw new Error(
          "ADMIN_PASSWORD não configurada. Defina uma senha forte na variável de ambiente ADMIN_PASSWORD antes do primeiro start.",
        );
      }
      const passwordIssue = validateAdminPasswordStrength(password);
      if (passwordIssue) {
        throw new Error(`ADMIN_PASSWORD inválida: ${passwordIssue} Defina uma senha forte na variável de ambiente ADMIN_PASSWORD.`);
      }
      await tx.run("INSERT INTO admin_users (name, email, password_hash, created_at) VALUES (?, ?, ?, ?)", [
        name,
        login,
        hashPassword(password),
        now,
      ]);
    }
  });
}
