import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { config } from "./config";
import { DEFAULT_SETTINGS, SEED_CATEGORIES, SEED_PRODUCTS, SEED_ZONES } from "./seed";

export type Db = DatabaseSync;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS admin_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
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
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  promo_price_cents INTEGER CHECK (promo_price_cents IS NULL OR promo_price_cents >= 0),
  image_url TEXT,
  includes TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  available INTEGER NOT NULL DEFAULT 1,
  featured INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE TABLE IF NOT EXISTS option_groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  min_selected INTEGER NOT NULL DEFAULT 0,
  max_selected INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS options (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id INTEGER NOT NULL REFERENCES option_groups(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price_cents INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS delivery_zones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  fee_cents INTEGER NOT NULL DEFAULT 0,
  eta_min_minutes INTEGER NOT NULL DEFAULT 40,
  eta_max_minutes INTEGER NOT NULL DEFAULT 60,
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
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
  id INTEGER PRIMARY KEY AUTOINCREMENT,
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
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_order_history_order ON order_status_history(order_id);
`;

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

export function openDatabase(databasePath: string): Db {
  if (databasePath !== ":memory:") {
    fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  }
  const db = new DatabaseSync(databasePath);
  db.exec("PRAGMA foreign_keys = ON;");
  if (databasePath !== ":memory:") db.exec("PRAGMA journal_mode = WAL;");
  db.exec(SCHEMA);
  return db;
}

export interface SeedOptions {
  adminName?: string;
  adminEmail?: string;
  adminPassword?: string;
}

export function seedDatabase(db: Db, options: SeedOptions = {}): void {
  const now = nowIso();

  const settingsRow = db.prepare("SELECT COUNT(*) AS count FROM settings").get() as { count: number };
  if (settingsRow.count === 0) {
    db.prepare("INSERT INTO settings (id, data, updated_at) VALUES (1, ?, ?)").run(JSON.stringify(DEFAULT_SETTINGS), now);
  }

  const categoryRow = db.prepare("SELECT COUNT(*) AS count FROM categories").get() as { count: number };
  if (categoryRow.count === 0) {
    const insertCategory = db.prepare(
      "INSERT INTO categories (name, slug, description, sort_order, active, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)",
    );
    const insertProduct = db.prepare(
      `INSERT INTO products
        (category_id, name, description, price_cents, promo_price_cents, image_url, includes, active, available, featured, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`,
    );
    const insertZone = db.prepare(
      "INSERT INTO delivery_zones (name, fee_cents, eta_min_minutes, eta_max_minutes, active, sort_order) VALUES (?, ?, ?, ?, 1, ?)",
    );

    db.exec("BEGIN IMMEDIATE");
    try {
      const categoryIds = new Map<string, number>();
      for (const category of SEED_CATEGORIES) {
        const info = insertCategory.run(category.name, category.slug, category.description, category.sortOrder, now, now);
        categoryIds.set(category.slug, Number(info.lastInsertRowid));
      }
      for (const product of SEED_PRODUCTS) {
        const categoryId = categoryIds.get(product.categorySlug);
        if (!categoryId) throw new Error(`Categoria não encontrada no seed: ${product.categorySlug}`);
        insertProduct.run(
          categoryId,
          product.name,
          product.description,
          product.priceCents,
          product.promoPriceCents ?? null,
          product.imageUrl,
          product.includes,
          product.available === false ? 0 : 1,
          product.featured ? 1 : 0,
          product.sortOrder,
          now,
          now,
        );
      }
      for (const zone of SEED_ZONES) {
        insertZone.run(zone.name, zone.feeCents, zone.etaMinMinutes, zone.etaMaxMinutes, zone.sortOrder);
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  const adminRow = db.prepare("SELECT COUNT(*) AS count FROM admin_users").get() as { count: number };
  if (adminRow.count === 0) {
    const email = (options.adminEmail ?? config.adminEmail).trim().toLowerCase();
    const password = options.adminPassword ?? config.adminPassword;
    const name = options.adminName ?? config.adminName;
    db.prepare("INSERT INTO admin_users (name, email, password_hash, created_at) VALUES (?, ?, ?, ?)").run(
      name,
      email,
      hashPassword(password),
      now,
    );
  }
}
