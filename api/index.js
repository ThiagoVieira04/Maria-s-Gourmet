// server/app.ts
import crypto2 from "crypto";
import fs from "fs";
import path2 from "path";
import cookieParser from "cookie-parser";
import express from "express";
import multer from "multer";

// server/config.ts
import "dotenv/config";
import path from "path";
var TIMEZONE = "America/Sao_Paulo";
var config = {
  isProduction: process.env.NODE_ENV === "production",
  port: Number(process.env.PORT ?? 3001),
  /** URL de conexão do PostgreSQL (Supabase). Use o Transaction pooler na Vercel. */
  databaseUrl: process.env.DATABASE_URL ?? "",
  distDir: path.resolve(process.env.DIST_DIR ?? path.join(process.cwd(), "dist")),
  adminName: process.env.ADMIN_NAME ?? "Maria's Gourmet",
  /** Usuário (ou e-mail) de login do admin criado no seed. ADMIN_EMAIL é aceito por compatibilidade. */
  adminLogin: (process.env.ADMIN_USERNAME ?? process.env.ADMIN_EMAIL ?? "marias").trim().toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD ?? "",
  sessionCookie: "mg_admin",
  sessionDays: 7
};
var MIN_ADMIN_PASSWORD_LENGTH = 8;
function validateAdminPasswordStrength(password) {
  if (password.length < MIN_ADMIN_PASSWORD_LENGTH) {
    return `Use pelo menos ${MIN_ADMIN_PASSWORD_LENGTH} caracteres.`;
  }
  return null;
}

// server/db.ts
import crypto from "crypto";
import pg from "pg";

// server/seed.ts
var SEED_HOURS = [
  { day: 0, closed: false, open: "11:00", close: "21:30" },
  { day: 1, closed: true, open: "11:00", close: "22:30" },
  { day: 2, closed: false, open: "11:00", close: "22:30" },
  { day: 3, closed: false, open: "11:00", close: "22:30" },
  { day: 4, closed: false, open: "11:00", close: "22:30" },
  { day: 5, closed: false, open: "11:00", close: "22:30" },
  { day: 6, closed: false, open: "11:00", close: "22:30" }
];
var DEFAULT_SETTINGS = {
  store: {
    name: "Maria's Gourmet",
    tagline: "Fa\xE7a seu pedido pelo nosso link e receba no conforto do seu lar.",
    description: "Comida caseira feita com carinho em Piabet\xE1. Quentinha completa por R$ 12, com salada \xE0 parte por conta da casa.",
    whatsapp: "",
    addressLine: "Piabet\xE1, Mag\xE9 \u2014 RJ",
    city: "Mag\xE9",
    state: "RJ",
    instagram: ""
  },
  hours: SEED_HOURS,
  manualStatus: "auto",
  delivery: {
    enabled: true,
    pickupEnabled: true,
    minOrderCents: 0,
    pickupAddress: "Piabet\xE1, Mag\xE9/RJ",
    pickupInstructions: "Endere\xE7o completo de retirada informado pela loja ap\xF3s a confirma\xE7\xE3o do pedido."
  },
  payments: {
    pixEnabled: true,
    cashEnabled: true,
    cardEnabled: true,
    pix: {
      keyType: "cpf",
      key: "01577749707",
      beneficiary: "Shirley Souza de Aguiar Cordeiro",
      city: "MAGE"
    }
  },
  demoData: true
};
var SEED_CATEGORIES = [
  {
    name: "Quentinhas",
    slug: "quentinhas",
    description: "Tamanho \xFAnico, R$ 12. Todas acompanham salada \xE0 parte, gr\xE1tis.",
    sortOrder: 1
  }
];
var SALADA = "Acompanha salada \xE0 parte, gr\xE1tis";
var SEED_PRODUCTS = [
  {
    categorySlug: "quentinhas",
    name: "Quentinha de Carne Assada",
    description: "Arroz soltinho, feij\xE3o temperado, carne assada suculenta fatiada e farofa da casa.",
    priceCents: 1200,
    imageUrl: "/images/quentinha-carne-assada.jpg",
    includes: SALADA,
    featured: true,
    sortOrder: 1
  },
  {
    categorySlug: "quentinhas",
    name: "Quentinha de Frango Empanado",
    description: "Arroz soltinho, feij\xE3o temperado, fil\xE9 de frango empanado crocante e acompanhamento do dia.",
    priceCents: 1200,
    imageUrl: "/images/quentinha-frango-empanado.jpg",
    includes: SALADA,
    featured: true,
    sortOrder: 2
  },
  {
    categorySlug: "quentinhas",
    name: "Quentinha de Costelinha Su\xEDna",
    description: "Arroz soltinho, feij\xE3o preto, costelinha su\xEDna dourada ao molho e farofa temperada.",
    priceCents: 1200,
    imageUrl: "/images/quentinha-costelinha-suina.jpg",
    includes: SALADA,
    featured: true,
    sortOrder: 3
  },
  {
    categorySlug: "quentinhas",
    name: "Quentinha de Costela com Batata",
    description: "Arroz, feij\xE3o preto, costela bovina cozida com batatas macias, farofa, maionese e ovo cozido.",
    priceCents: 1200,
    imageUrl: "/images/quentinha-costela-com-batata.jpg",
    includes: SALADA,
    sortOrder: 4
  },
  {
    categorySlug: "quentinhas",
    name: "Quentinha com Feij\xE3o Mexicano",
    description: "Arroz soltinho, feij\xE3o mexicano temperado especial da casa, farofa, ovo cozido e acompanhamentos do dia.",
    priceCents: 1200,
    imageUrl: "/images/quentinha-feijao-mexicano.jpg",
    includes: SALADA,
    sortOrder: 5
  }
];
var SEED_ZONES = [
  { name: "Piabet\xE1 \u2014 Centro e proximidades", feeCents: 500, etaMinMinutes: 35, etaMaxMinutes: 50, sortOrder: 1 },
  { name: "Piabet\xE1 \u2014 demais bairros", feeCents: 700, etaMinMinutes: 40, etaMaxMinutes: 60, sortOrder: 2 },
  { name: "Fragoso", feeCents: 900, etaMinMinutes: 50, etaMaxMinutes: 70, sortOrder: 3 },
  { name: "Santo Aleixo", feeCents: 1e3, etaMinMinutes: 55, etaMaxMinutes: 75, sortOrder: 4 },
  { name: "Suru\xED", feeCents: 1e3, etaMinMinutes: 60, etaMaxMinutes: 80, sortOrder: 5 },
  { name: "Vila Inhomirim", feeCents: 1e3, etaMinMinutes: 60, etaMaxMinutes: 80, sortOrder: 6 }
];

// server/db.ts
var { Pool } = pg;
var SCHEMA_SQL = `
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
var RLS_SQL = `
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
function toPgPlaceholders(sql) {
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
function splitSqlStatements(sql) {
  return sql.split(";").map((statement) => statement.trim()).filter(Boolean);
}
function makeDb(executor, close) {
  const db = {
    async all(sql, params = []) {
      const result = await executor(sql, params);
      return result.rows;
    },
    async get(sql, params = []) {
      const result = await executor(sql, params);
      return result.rows[0] ?? null;
    },
    async run(sql, params = []) {
      const result = await executor(sql, params);
      return result.rowCount ?? 0;
    },
    async exec(sql) {
      for (const statement of splitSqlStatements(sql)) {
        await executor(statement);
      }
    },
    async tx() {
      throw new Error("Transa\xE7\xF5es aninhadas n\xE3o s\xE3o suportadas.");
    },
    close
  };
  return db;
}
function createDbFromPool(pool) {
  const db = makeDb((sql, params) => pool.query(toPgPlaceholders(sql), params), async () => {
    await pool.end();
  });
  db.tx = async (fn) => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const txDb = makeDb((sql, params) => client.query(toPgPlaceholders(sql), params), async () => {
      });
      const result = await fn(txDb);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      try {
        await client.query("ROLLBACK");
      } catch {
      }
      throw error;
    } finally {
      client.release?.();
    }
  };
  return db;
}
var TRANSIENT_DDL_CODES = /* @__PURE__ */ new Set(["23505", "42P07", "42710", "40P01"]);
async function execSchemaWithRetry(db, sql) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await db.exec(sql);
      return;
    } catch (error) {
      const code = error.code;
      if (attempt >= 4 || !code || !TRANSIENT_DDL_CODES.has(code)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 120 * (attempt + 1)));
    }
  }
}
async function migrate(db, options = {}) {
  await execSchemaWithRetry(db, SCHEMA_SQL);
  if (options.enableRls !== false) {
    await execSchemaWithRetry(db, RLS_SQL);
  }
}
async function applyDataMigrations(db) {
  const migrationId = "2026-12-28-cardapio-audio-v1";
  const alreadyApplied = await db.get("SELECT id FROM app_migrations WHERE id = ?", [migrationId]);
  if (alreadyApplied) return;
  const legacyNames = [
    "Quentinha Acebolada",
    "Quentinha de Frango Grelhado",
    "Quentinha de Costela",
    "Quentinha \xE0 Parmegiana",
    "Quentinha Vegetariana"
  ];
  const now = nowIso();
  await db.tx(async (tx) => {
    const concurrent = await tx.get("SELECT id FROM app_migrations WHERE id = ?", [migrationId]);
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
          oldName
        ]
      );
    }
    await tx.run("INSERT INTO app_migrations (id, applied_at) VALUES (?, ?) ON CONFLICT (id) DO NOTHING", [migrationId, now]);
  });
}
async function openDatabase(connectionString = config.databaseUrl) {
  if (!connectionString) {
    throw new Error("DATABASE_URL n\xE3o configurada. Defina a URL do PostgreSQL/Supabase antes de iniciar o servidor.");
  }
  const isLocal = /localhost|127\.0\.0\.1/.test(connectionString);
  const pool = new Pool({
    connectionString,
    ssl: isLocal ? void 0 : { rejectUnauthorized: false },
    max: 3,
    idleTimeoutMillis: 1e4,
    connectionTimeoutMillis: 1e4
  });
  pool.on("error", (error) => console.error("[postgres] erro inesperado no pool:", error.message));
  const db = createDbFromPool(pool);
  await migrate(db);
  await applyDataMigrations(db);
  return db;
}
function nowIso() {
  return (/* @__PURE__ */ new Date()).toISOString();
}
function generateToken(bytes = 24) {
  return crypto.randomBytes(bytes).toString("base64url");
}
function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}
function verifyPassword(password, stored) {
  const [scheme, salt, expectedHex] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !expectedHex) return false;
  const expected = Buffer.from(expectedHex, "hex");
  const actual = crypto.scryptSync(password, salt, expected.length);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}
function slugify(value) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "categoria";
}
async function seedDatabase(db, options = {}) {
  const now = nowIso();
  await db.tx(async (tx) => {
    const claim = await tx.get(
      "INSERT INTO seed_state (id) VALUES (1) ON CONFLICT (id) DO NOTHING RETURNING id"
    );
    if (!claim) return;
    const settingsRow = await tx.get("SELECT COUNT(*) AS count FROM settings");
    if (Number(settingsRow?.count ?? 0) === 0) {
      await tx.run("INSERT INTO settings (id, data, updated_at) VALUES (1, ?, ?)", [JSON.stringify(DEFAULT_SETTINGS), now]);
    }
    const categoryRow = await tx.get("SELECT COUNT(*) AS count FROM categories");
    if (Number(categoryRow?.count ?? 0) === 0) {
      const categoryIds = /* @__PURE__ */ new Map();
      for (const category of SEED_CATEGORIES) {
        const inserted = await tx.get(
          "INSERT INTO categories (name, slug, description, sort_order, active, created_at, updated_at) VALUES (?, ?, ?, ?, TRUE, ?, ?) RETURNING id",
          [category.name, category.slug, category.description, category.sortOrder, now, now]
        );
        if (!inserted) throw new Error(`Categoria n\xE3o criada no seed: ${category.slug}`);
        categoryIds.set(category.slug, inserted.id);
      }
      for (const product of SEED_PRODUCTS) {
        const categoryId = categoryIds.get(product.categorySlug);
        if (!categoryId) throw new Error(`Categoria n\xE3o encontrada no seed: ${product.categorySlug}`);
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
            now
          ]
        );
      }
      for (const zone of SEED_ZONES) {
        await tx.run(
          "INSERT INTO delivery_zones (name, fee_cents, eta_min_minutes, eta_max_minutes, active, sort_order) VALUES (?, ?, ?, ?, TRUE, ?)",
          [zone.name, zone.feeCents, zone.etaMinMinutes, zone.etaMaxMinutes, zone.sortOrder]
        );
      }
    }
    const adminRow = await tx.get("SELECT COUNT(*) AS count FROM admin_users");
    if (Number(adminRow?.count ?? 0) === 0) {
      const login = (options.adminLogin ?? config.adminLogin).trim().toLowerCase();
      const password = options.adminPassword ?? config.adminPassword;
      const name = options.adminName ?? config.adminName;
      if (!password) {
        throw new Error(
          "ADMIN_PASSWORD n\xE3o configurada. Defina uma senha forte na vari\xE1vel de ambiente ADMIN_PASSWORD antes do primeiro start."
        );
      }
      const passwordIssue = validateAdminPasswordStrength(password);
      if (passwordIssue) {
        throw new Error(`ADMIN_PASSWORD inv\xE1lida: ${passwordIssue} Defina uma senha forte na vari\xE1vel de ambiente ADMIN_PASSWORD.`);
      }
      await tx.run("INSERT INTO admin_users (name, email, password_hash, created_at) VALUES (?, ?, ?, ?)", [
        name,
        login,
        hashPassword(password),
        now
      ]);
    }
  });
}

// server/errors.ts
var HttpError = class extends Error {
  status;
  code;
  details;
  constructor(status, message, code, details) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
};
function badRequest(message, code, details) {
  throw new HttpError(400, message, code, details);
}
function notFound(message = "N\xE3o encontrado.") {
  throw new HttpError(404, message, "NOT_FOUND");
}
function conflict(message, code) {
  throw new HttpError(409, message, code);
}

// server/order-service.ts
import QRCode from "qrcode";

// server/pix.ts
function onlyDigits(value) {
  return value.replace(/\D+/g, "");
}
function toAsciiUpper(value) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 ]/g, " ").replace(/\s+/g, " ").trim().toUpperCase();
}
function emv(id, value) {
  const length = value.length;
  if (length > 99) throw new Error(`Campo EMV ${id} excede 99 caracteres.`);
  return `${id}${String(length).padStart(2, "0")}${value}`;
}
function crc16(payload) {
  let crc = 65535;
  const bytes = new TextEncoder().encode(payload);
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 32768) !== 0 ? (crc << 1 ^ 4129) & 65535 : crc << 1 & 65535;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}
function merchantName(name) {
  const normalized = toAsciiUpper(name);
  const words = normalized.split(" ").filter(Boolean);
  let result = "";
  for (const word of words) {
    const candidate = result ? `${result} ${word}` : word;
    if (candidate.length > 25) break;
    result = candidate;
  }
  if (!result) result = normalized.replace(/\s+/g, "").slice(0, 25);
  return result || "RECEBEDOR";
}
function merchantCity(city) {
  return toAsciiUpper(city).slice(0, 15) || "BRASIL";
}
function sanitizeTxid(txid) {
  const cleaned = txid.replace(/[^A-Za-z0-9]/g, "").slice(0, 25);
  return cleaned || "***";
}
function buildPixPayload(input) {
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    throw new Error("Valor do PIX inv\xE1lido.");
  }
  const key = onlyDigits(input.key);
  if (key.length !== 11) throw new Error("A chave PIX deve ser um CPF com 11 d\xEDgitos.");
  const merchantAccount = emv("26", emv("00", "br.gov.bcb.pix") + emv("01", key));
  const amount = (input.amountCents / 100).toFixed(2);
  const payloadWithoutCrc = emv("00", "01") + merchantAccount + emv("52", "0000") + emv("53", "986") + emv("54", amount) + emv("58", "BR") + emv("59", merchantName(input.beneficiary)) + emv("60", merchantCity(input.city)) + emv("62", emv("05", sanitizeTxid(input.txid))) + "6304";
  return payloadWithoutCrc + crc16(payloadWithoutCrc);
}

// server/repository.ts
async function getSettings(db) {
  const row = await db.get("SELECT data FROM settings WHERE id = 1");
  if (!row) return structuredClone(DEFAULT_SETTINGS);
  const parsed = JSON.parse(row.data);
  return {
    store: { ...DEFAULT_SETTINGS.store, ...parsed.store ?? {} },
    hours: parsed.hours ?? DEFAULT_SETTINGS.hours,
    manualStatus: parsed.manualStatus ?? DEFAULT_SETTINGS.manualStatus,
    delivery: { ...DEFAULT_SETTINGS.delivery, ...parsed.delivery ?? {} },
    payments: {
      ...DEFAULT_SETTINGS.payments,
      ...parsed.payments ?? {},
      pix: { ...DEFAULT_SETTINGS.payments.pix, ...parsed.payments?.pix ?? {} }
    },
    demoData: parsed.demoData ?? DEFAULT_SETTINGS.demoData
  };
}
async function saveSettings(db, settings) {
  await db.run(
    "INSERT INTO settings (id, data, updated_at) VALUES (1, ?, ?) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at",
    [JSON.stringify(settings), nowIso()]
  );
  return getSettings(db);
}
function mapCategory(row) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    sortOrder: row.sort_order,
    active: Boolean(row.active),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}
async function listCategories(db, includeInactive = false) {
  const where = includeInactive ? "" : "WHERE active = TRUE";
  const rows = await db.all(`SELECT * FROM categories ${where} ORDER BY sort_order ASC, id ASC`);
  return rows.map(mapCategory);
}
async function uniqueCategorySlug(db, base, excludeId) {
  const root = slugify(base);
  let candidate = root;
  let suffix = 2;
  for (; ; ) {
    const row = await db.get("SELECT id FROM categories WHERE slug = ?", [candidate]);
    if (!row || row.id === excludeId) return candidate;
    candidate = `${root}-${suffix}`;
    suffix += 1;
  }
}
async function createCategory(db, input) {
  const now = nowIso();
  const slug = await uniqueCategorySlug(db, input.name);
  const row = await db.get(
    "INSERT INTO categories (name, slug, description, sort_order, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *",
    [input.name, slug, input.description, input.sortOrder, input.active, now, now]
  );
  if (!row) throw new Error("Categoria n\xE3o foi criada.");
  return mapCategory(row);
}
async function updateCategory(db, id, input) {
  const existing = await db.get("SELECT * FROM categories WHERE id = ?", [id]);
  if (!existing) notFound("Categoria n\xE3o encontrada.");
  const slug = await uniqueCategorySlug(db, input.name, id);
  const row = await db.get(
    "UPDATE categories SET name = ?, slug = ?, description = ?, sort_order = ?, active = ?, updated_at = ? WHERE id = ? RETURNING *",
    [input.name, slug, input.description, input.sortOrder, input.active, nowIso(), id]
  );
  if (!row) notFound("Categoria n\xE3o encontrada.");
  return mapCategory(row);
}
async function deleteCategory(db, id) {
  const existing = await db.get("SELECT id FROM categories WHERE id = ?", [id]);
  if (!existing) notFound("Categoria n\xE3o encontrada.");
  const products = await db.get("SELECT COUNT(*) AS count FROM products WHERE category_id = ?", [id]);
  if (Number(products?.count ?? 0) > 0) {
    conflict("Esta categoria possui produtos. Mova ou exclua os produtos antes de remov\xEA-la.", "CATEGORY_HAS_PRODUCTS");
  }
  await db.run("DELETE FROM categories WHERE id = ?", [id]);
}
function mapOption(row) {
  return {
    id: row.id,
    name: row.name,
    priceCents: row.price_cents,
    active: Boolean(row.active),
    sortOrder: row.sort_order
  };
}
async function getOptionGroups(db, productId, publicOnly) {
  const groups = await db.all(
    "SELECT * FROM option_groups WHERE product_id = ? ORDER BY sort_order ASC, id ASC",
    [productId]
  );
  return Promise.all(
    groups.map(async (group) => {
      const options = publicOnly ? await db.all(
        "SELECT * FROM options WHERE group_id = ? AND active = TRUE ORDER BY sort_order ASC, id ASC",
        [group.id]
      ) : await db.all("SELECT * FROM options WHERE group_id = ? ORDER BY sort_order ASC, id ASC", [group.id]);
      return {
        id: group.id,
        name: group.name,
        minSelected: group.min_selected,
        maxSelected: group.max_selected,
        sortOrder: group.sort_order,
        options: options.map(mapOption)
      };
    })
  );
}
async function mapProduct(db, row, publicOnly) {
  return {
    id: row.id,
    categoryId: row.category_id,
    name: row.name,
    description: row.description,
    priceCents: row.price_cents,
    promoPriceCents: row.promo_price_cents,
    imageUrl: row.image_url,
    includes: row.includes,
    active: Boolean(row.active),
    available: Boolean(row.available),
    featured: Boolean(row.featured),
    sortOrder: row.sort_order,
    optionGroups: await getOptionGroups(db, row.id, publicOnly),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}
async function listProducts(db, options = {}) {
  const publicOnly = options.publicOnly ?? false;
  const rows = publicOnly ? await db.all(
    `SELECT p.* FROM products p
         JOIN categories c ON c.id = p.category_id
         WHERE p.active = TRUE AND c.active = TRUE
         ORDER BY c.sort_order ASC, c.id ASC, p.sort_order ASC, p.id ASC`
  ) : await db.all(
    `SELECT p.* FROM products p
         JOIN categories c ON c.id = p.category_id
         ORDER BY c.sort_order ASC, c.id ASC, p.sort_order ASC, p.id ASC`
  );
  return Promise.all(rows.map((row) => mapProduct(db, row, publicOnly)));
}
async function getProduct(db, id) {
  const row = await db.get("SELECT * FROM products WHERE id = ?", [id]);
  return row ? mapProduct(db, row, false) : null;
}
async function replaceOptionGroups(db, productId, groups) {
  await db.run("DELETE FROM option_groups WHERE product_id = ?", [productId]);
  for (let groupIndex = 0; groupIndex < groups.length; groupIndex += 1) {
    const group = groups[groupIndex];
    const insertedGroup = await db.get(
      "INSERT INTO option_groups (product_id, name, min_selected, max_selected, sort_order) VALUES (?, ?, ?, ?, ?) RETURNING id",
      [productId, group.name, group.minSelected, group.maxSelected, group.sortOrder ?? groupIndex]
    );
    if (!insertedGroup) throw new Error("Grupo de op\xE7\xF5es n\xE3o foi criado.");
    for (let optionIndex = 0; optionIndex < group.options.length; optionIndex += 1) {
      const option = group.options[optionIndex];
      await db.run(
        "INSERT INTO options (group_id, name, price_cents, active, sort_order) VALUES (?, ?, ?, ?, ?)",
        [insertedGroup.id, option.name, option.priceCents, option.active, option.sortOrder ?? optionIndex]
      );
    }
  }
}
async function createProduct(db, input) {
  const category = await db.get("SELECT id FROM categories WHERE id = ?", [input.categoryId]);
  if (!category) throw conflict("Categoria n\xE3o encontrada.", "CATEGORY_NOT_FOUND");
  const now = nowIso();
  return db.tx(async (tx) => {
    const inserted = await tx.get(
      `INSERT INTO products
        (category_id, name, description, price_cents, promo_price_cents, image_url, includes, active, available, featured, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      [
        input.categoryId,
        input.name,
        input.description,
        input.priceCents,
        input.promoPriceCents,
        input.imageUrl,
        input.includes,
        input.active,
        input.available,
        input.featured,
        input.sortOrder,
        now,
        now
      ]
    );
    if (!inserted) throw new Error("Produto n\xE3o foi criado.");
    await replaceOptionGroups(tx, inserted.id, input.optionGroups);
    const created = await getProduct(tx, inserted.id);
    if (!created) throw notFound("Produto n\xE3o encontrado ap\xF3s cria\xE7\xE3o.");
    return created;
  });
}
async function updateProduct(db, id, input) {
  const existing = await db.get("SELECT id FROM products WHERE id = ?", [id]);
  if (!existing) notFound("Produto n\xE3o encontrado.");
  const category = await db.get("SELECT id FROM categories WHERE id = ?", [input.categoryId]);
  if (!category) throw conflict("Categoria n\xE3o encontrada.", "CATEGORY_NOT_FOUND");
  return db.tx(async (tx) => {
    await tx.run(
      `UPDATE products SET
        category_id = ?, name = ?, description = ?, price_cents = ?, promo_price_cents = ?, image_url = ?,
        includes = ?, active = ?, available = ?, featured = ?, sort_order = ?, updated_at = ?
       WHERE id = ?`,
      [
        input.categoryId,
        input.name,
        input.description,
        input.priceCents,
        input.promoPriceCents,
        input.imageUrl,
        input.includes,
        input.active,
        input.available,
        input.featured,
        input.sortOrder,
        nowIso(),
        id
      ]
    );
    await replaceOptionGroups(tx, id, input.optionGroups);
    const updated = await getProduct(tx, id);
    if (!updated) throw notFound("Produto n\xE3o encontrado.");
    return updated;
  });
}
async function deleteProduct(db, id) {
  const existing = await db.get("SELECT id FROM products WHERE id = ?", [id]);
  if (!existing) notFound("Produto n\xE3o encontrado.");
  await db.run("DELETE FROM products WHERE id = ?", [id]);
}
function mapZone(row) {
  return {
    id: row.id,
    name: row.name,
    feeCents: row.fee_cents,
    etaMinMinutes: row.eta_min_minutes,
    etaMaxMinutes: row.eta_max_minutes,
    active: Boolean(row.active),
    sortOrder: row.sort_order
  };
}
async function listZones(db, includeInactive = false) {
  const where = includeInactive ? "" : "WHERE active = TRUE";
  const rows = await db.all(`SELECT * FROM delivery_zones ${where} ORDER BY sort_order ASC, id ASC`);
  return rows.map(mapZone);
}
async function createZone(db, input) {
  const row = await db.get(
    "INSERT INTO delivery_zones (name, fee_cents, eta_min_minutes, eta_max_minutes, active, sort_order) VALUES (?, ?, ?, ?, ?, ?) RETURNING *",
    [input.name, input.feeCents, input.etaMinMinutes, input.etaMaxMinutes, input.active, input.sortOrder]
  );
  if (!row) throw new Error("Bairro/regi\xE3o n\xE3o foi criado.");
  return mapZone(row);
}
async function updateZone(db, id, input) {
  const existing = await db.get("SELECT id FROM delivery_zones WHERE id = ?", [id]);
  if (!existing) notFound("Bairro/regi\xE3o n\xE3o encontrado.");
  const row = await db.get(
    "UPDATE delivery_zones SET name = ?, fee_cents = ?, eta_min_minutes = ?, eta_max_minutes = ?, active = ?, sort_order = ? WHERE id = ? RETURNING *",
    [input.name, input.feeCents, input.etaMinMinutes, input.etaMaxMinutes, input.active, input.sortOrder, id]
  );
  if (!row) notFound("Bairro/regi\xE3o n\xE3o encontrado.");
  return mapZone(row);
}
async function deleteZone(db, id) {
  const existing = await db.get("SELECT id FROM delivery_zones WHERE id = ?", [id]);
  if (!existing) notFound("Bairro/regi\xE3o n\xE3o encontrado.");
  await db.run("DELETE FROM delivery_zones WHERE id = ?", [id]);
}
function mapAdmin(row) {
  return { id: row.id, name: row.name, email: row.email };
}
async function findAdminByLogin(db, login) {
  const row = await db.get("SELECT * FROM admin_users WHERE lower(email) = lower(?) LIMIT 1", [login.trim()]);
  if (!row) return null;
  return { ...mapAdmin(row), passwordHash: row.password_hash };
}
async function updateAdminLogin(db, id, login) {
  await db.run("UPDATE admin_users SET email = ? WHERE id = ?", [login.trim().toLowerCase(), id]);
}
async function updateAdminPassword(db, id, passwordHash) {
  await db.run("UPDATE admin_users SET password_hash = ? WHERE id = ?", [passwordHash, id]);
}
async function createSession(db, adminId, days) {
  const token = generateToken(32);
  const now = /* @__PURE__ */ new Date();
  const expires = new Date(now.getTime() + days * 24 * 60 * 60 * 1e3);
  await db.run("DELETE FROM sessions WHERE expires_at <= ?", [now.toISOString()]);
  await db.run("INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)", [
    sha256(token),
    adminId,
    expires.toISOString(),
    now.toISOString()
  ]);
  return token;
}
async function getAdminBySessionToken(db, token) {
  if (!token) return null;
  const row = await db.get(
    `SELECT u.id, u.name, u.email
     FROM sessions s JOIN admin_users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
    [sha256(token), nowIso()]
  );
  return row ? mapAdmin(row) : null;
}
async function deleteSession(db, token) {
  if (!token) return;
  await db.run("DELETE FROM sessions WHERE token_hash = ?", [sha256(token)]);
}
async function deleteAdminSessions(db, adminId) {
  await db.run("DELETE FROM sessions WHERE user_id = ?", [adminId]);
}

// server/store-state.ts
var WEEKDAYS = ["domingo", "segunda", "ter\xE7a", "quarta", "quinta", "sexta", "s\xE1bado"];
var WEEKDAY_TO_INDEX = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6
};
var formatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TIMEZONE,
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23"
});
function localWeekdayAndMinutes(now) {
  const parts = formatter.formatToParts(now);
  const weekdayName = parts.find((p) => p.type === "weekday")?.value ?? "Sun";
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return { weekday: WEEKDAY_TO_INDEX[weekdayName] ?? 0, minutes: hour * 60 + minute };
}
function parseTimeToMinutes(value) {
  const [hours, minutes] = value.split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return 0;
  return hours * 60 + minutes;
}
function getDay(hours, day) {
  return hours.find((h) => h.day === day);
}
function isWithinPeriod(entry, minutes) {
  if (entry.closed) return false;
  const open = parseTimeToMinutes(entry.open);
  const close = parseTimeToMinutes(entry.close);
  if (close <= open) {
    return minutes >= open || minutes < close;
  }
  return minutes >= open && minutes < close;
}
function computeStoreState(settings, now = /* @__PURE__ */ new Date()) {
  if (settings.manualStatus === "open") {
    return { isOpen: true, message: "Estamos abertos e recebendo pedidos.", nextOpening: null };
  }
  if (settings.manualStatus === "closed") {
    return { isOpen: false, message: "Loja fechada temporariamente. Voltamos em breve!", nextOpening: null };
  }
  const { weekday, minutes } = localWeekdayAndMinutes(now);
  const today = getDay(settings.hours, weekday);
  if (today && isWithinPeriod(today, minutes)) {
    return { isOpen: true, message: `Aberto agora \u2022 pedidos at\xE9 ${today.close}`, nextOpening: null };
  }
  if (today && !today.closed) {
    const openToday = parseTimeToMinutes(today.open);
    const closeToday = parseTimeToMinutes(today.close);
    if (closeToday > openToday && minutes < openToday) {
      return {
        isOpen: false,
        message: `Fechado no momento \u2022 abre hoje \xE0s ${today.open}`,
        nextOpening: { day: weekday, time: today.open }
      };
    }
  }
  for (let offset = 1; offset <= 7; offset += 1) {
    const dayIndex = (weekday + offset) % 7;
    const entry = getDay(settings.hours, dayIndex);
    if (!entry || entry.closed) continue;
    const label = offset === 1 ? "amanh\xE3" : WEEKDAYS[dayIndex];
    return {
      isOpen: false,
      message: `Fechado no momento \u2022 abre ${label} \xE0s ${entry.open}`,
      nextOpening: { day: dayIndex, time: entry.open }
    };
  }
  return { isOpen: false, message: "Fechado no momento.", nextOpening: null };
}

// server/order-service.ts
var brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
var PUBLIC_ORDER_TOKEN_TTL_DAYS = 90;
var PUBLIC_ORDER_TOKEN_TTL_MS = PUBLIC_ORDER_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1e3;
var STATUS_LABELS = {
  awaiting_payment: "Aguardando pagamento",
  payment_review: "Pagamento em confer\xEAncia",
  received: "Recebido",
  preparing: "Em preparo",
  out_for_delivery: "Saiu para entrega",
  ready_for_pickup: "Pronto para retirada",
  delivered: "Entregue",
  picked_up: "Retirado",
  cancelled: "Cancelado"
};
var PIX_WAITING_STATUSES = ["awaiting_payment", "payment_review"];
async function getRawOrderById(db, id) {
  return db.get("SELECT * FROM orders WHERE id = ?", [id]);
}
async function getRawOrderByToken(db, token) {
  const cutoff = new Date(Date.now() - PUBLIC_ORDER_TOKEN_TTL_MS).toISOString();
  return db.get("SELECT * FROM orders WHERE public_token = ? AND created_at >= ?", [token, cutoff]);
}
async function toOrderDto(db, row, settings) {
  const itemRows = await db.all("SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC", [row.id]);
  const items = itemRows.map((item) => ({
    id: item.id,
    productId: item.product_id,
    name: item.name,
    imageUrl: item.image_url,
    unitPriceCents: item.unit_price_cents,
    quantity: item.quantity,
    notes: item.notes,
    options: JSON.parse(item.options_json),
    lineTotalCents: item.line_total_cents
  }));
  const historyRows = await db.all(
    "SELECT * FROM order_status_history WHERE order_id = ? ORDER BY created_at ASC, id ASC",
    [row.id]
  );
  const history = historyRows.map((entry) => ({
    status: entry.status,
    note: entry.note,
    createdAt: entry.created_at
  }));
  let pix = null;
  if (row.pix_payload && row.payment_method === "pix" && PIX_WAITING_STATUSES.includes(row.status)) {
    const qrCodeDataUrl = await QRCode.toDataURL(row.pix_payload, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 360,
      color: { dark: "#3b0910", light: "#ffffff" }
    });
    pix = {
      payload: row.pix_payload,
      qrCodeDataUrl,
      beneficiary: settings.payments.pix.beneficiary,
      amountCents: row.total_cents,
      txid: row.pix_txid ?? ""
    };
  }
  return {
    id: row.id,
    token: row.public_token,
    code: row.code,
    status: row.status,
    paymentStatus: row.payment_status,
    paymentMethod: row.payment_method,
    fulfillment: row.fulfillment,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    address: row.address_json ? JSON.parse(row.address_json) : null,
    zoneId: row.zone_id,
    zoneName: row.zone_name,
    deliveryFeeCents: row.delivery_fee_cents,
    subtotalCents: row.subtotal_cents,
    totalCents: row.total_cents,
    notes: row.notes,
    changeForCents: row.change_for_cents,
    cardType: row.card_type,
    pix,
    items,
    history,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    paidAt: row.paid_at
  };
}
async function addHistory(db, orderId, status, note, createdAt = nowIso()) {
  await db.run("INSERT INTO order_status_history (order_id, status, note, created_at) VALUES (?, ?, ?, ?)", [
    orderId,
    status,
    note,
    createdAt
  ]);
}
async function createOrder(db, settings, input) {
  const now = /* @__PURE__ */ new Date();
  const state = computeStoreState(settings, now);
  if (!state.isOpen) {
    throw conflict(state.message || "A loja est\xE1 fechada no momento.", "STORE_CLOSED");
  }
  const isDelivery = input.fulfillment === "delivery";
  if (isDelivery && !settings.delivery.enabled) {
    throw badRequest("A entrega est\xE1 desativada no momento. Escolha retirada ou tente novamente mais tarde.", "DELIVERY_DISABLED");
  }
  if (!isDelivery && !settings.delivery.pickupEnabled) {
    throw badRequest("A retirada est\xE1 desativada no momento. Escolha entrega.", "PICKUP_DISABLED");
  }
  const method = input.paymentMethod;
  if (method === "pix" && !settings.payments.pixEnabled) throw badRequest("O pagamento via PIX est\xE1 indispon\xEDvel no momento.", "PAYMENT_DISABLED");
  if (method === "cash" && !settings.payments.cashEnabled) throw badRequest("O pagamento em dinheiro est\xE1 indispon\xEDvel no momento.", "PAYMENT_DISABLED");
  if (method === "card" && !settings.payments.cardEnabled) throw badRequest("O pagamento no cart\xE3o est\xE1 indispon\xEDvel no momento.", "PAYMENT_DISABLED");
  let zone = null;
  if (isDelivery) {
    const zones = await listZones(db, false);
    const found = zones.find((z2) => z2.id === input.zoneId);
    if (!found) {
      throw badRequest("O bairro selecionado n\xE3o est\xE1 mais dispon\xEDvel para entrega. Escolha outra op\xE7\xE3o.", "ZONE_UNAVAILABLE");
    }
    zone = { id: found.id, name: found.name, feeCents: found.feeCents };
  }
  const categories = new Map((await listCategories(db, true)).map((category) => [category.id, category]));
  const products = new Map((await listProducts(db)).map((product) => [product.id, product]));
  const draftItems = [];
  let subtotalCents = 0;
  for (const item of input.items) {
    const product = products.get(item.productId);
    if (!product) {
      throw conflict("Um dos itens do pedido n\xE3o existe mais. Atualize sua sacola.", "PRODUCT_NOT_FOUND");
    }
    const category = categories.get(product.categoryId);
    if (!product.active || !product.available || !category?.active) {
      throw conflict(`${product.name} n\xE3o est\xE1 dispon\xEDvel no momento. Remova o item ou tente novamente mais tarde.`, "PRODUCT_UNAVAILABLE");
    }
    const uniqueOptionIds = [...new Set(item.optionIds)];
    const optionLookup = /* @__PURE__ */ new Map();
    for (const group of product.optionGroups) {
      for (const option of group.options) {
        if (option.active) {
          optionLookup.set(option.id, {
            groupId: group.id,
            groupName: group.name,
            name: option.name,
            priceCents: option.priceCents
          });
        }
      }
    }
    const selected = [];
    for (const optionId of uniqueOptionIds) {
      const option = optionLookup.get(optionId);
      if (!option) {
        throw badRequest(`Uma op\xE7\xE3o escolhida para "${product.name}" n\xE3o est\xE1 mais dispon\xEDvel.`, "OPTION_UNAVAILABLE");
      }
      selected.push({ group: option.groupName, name: option.name, priceCents: option.priceCents });
    }
    const includedItems = /salada/i.test(product.includes) ? [{ group: "Acompanha", name: "Salada \xE0 parte (inclu\xEDda)", priceCents: 0 }] : [];
    for (const group of product.optionGroups) {
      const count = uniqueOptionIds.filter((optionId) => optionLookup.get(optionId)?.groupId === group.id).length;
      const activeOptionsCount = group.options.filter((option) => option.active).length;
      const effectiveMax = Math.min(group.maxSelected, activeOptionsCount);
      if (count < group.minSelected) {
        throw badRequest(`Escolha pelo menos ${group.minSelected} op\xE7\xE3o(\xF5es) em "${group.name}" para ${product.name}.`, "OPTION_REQUIRED");
      }
      if (count > effectiveMax) {
        throw badRequest(`Escolha no m\xE1ximo ${effectiveMax} op\xE7\xE3o(\xF5es) em "${group.name}" para ${product.name}.`, "OPTION_LIMIT");
      }
    }
    const basePrice = product.promoPriceCents ?? product.priceCents;
    const unitPriceCents = basePrice + selected.reduce((sum, option) => sum + option.priceCents, 0);
    const lineTotalCents = unitPriceCents * item.quantity;
    draftItems.push({
      productId: product.id,
      name: product.name,
      imageUrl: product.imageUrl,
      unitPriceCents,
      quantity: item.quantity,
      notes: item.notes,
      options: [...includedItems, ...selected],
      lineTotalCents
    });
    subtotalCents += lineTotalCents;
  }
  if (isDelivery && settings.delivery.minOrderCents > 0 && subtotalCents < settings.delivery.minOrderCents) {
    throw badRequest(
      `O pedido m\xEDnimo para entrega \xE9 ${brl.format(settings.delivery.minOrderCents / 100)}. Adicione mais itens \xE0 sacola.`,
      "MIN_ORDER"
    );
  }
  const deliveryFeeCents = zone?.feeCents ?? 0;
  const totalCents = subtotalCents + deliveryFeeCents;
  if (method === "pix" && totalCents <= 0) {
    throw badRequest("N\xE3o \xE9 poss\xEDvel gerar PIX para um pedido sem valor.", "INVALID_TOTAL");
  }
  if (method === "cash" && input.changeForCents !== null && input.changeForCents < totalCents) {
    throw badRequest("O valor informado para troco precisa ser maior ou igual ao total do pedido.", "INVALID_CHANGE");
  }
  const address = isDelivery ? input.address : null;
  const token = generateToken(24);
  const status = method === "pix" ? "awaiting_payment" : "received";
  const timestamp = now.toISOString();
  const orderId = await db.tx(async (tx) => {
    const inserted = await tx.get(
      `INSERT INTO orders
        (code, public_token, customer_name, customer_phone, fulfillment, address_json, zone_id, zone_name,
         delivery_fee_cents, subtotal_cents, total_cents, payment_method, payment_status, change_for_cents, card_type,
         notes, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?) RETURNING id`,
      [
        `TMP-${token.slice(0, 10)}`,
        token,
        input.customer.name,
        input.customer.phone,
        input.fulfillment,
        address ? JSON.stringify(address) : null,
        zone?.id ?? null,
        zone?.name ?? null,
        deliveryFeeCents,
        subtotalCents,
        totalCents,
        method,
        method === "cash" ? input.changeForCents : null,
        method === "card" ? input.cardType : null,
        input.notes,
        status,
        timestamp,
        timestamp
      ]
    );
    if (!inserted) throw new Error("Pedido n\xE3o foi criado.");
    const id = inserted.id;
    const code = `MG-${String(id).padStart(4, "0")}`;
    let pixTxid = null;
    let pixPayload = null;
    if (method === "pix") {
      pixTxid = `MG${String(id).padStart(4, "0")}`;
      pixPayload = buildPixPayload({
        key: settings.payments.pix.key,
        beneficiary: settings.payments.pix.beneficiary,
        city: settings.payments.pix.city,
        amountCents: totalCents,
        txid: pixTxid
      });
    }
    await tx.run("UPDATE orders SET code = ?, pix_txid = ?, pix_payload = ? WHERE id = ?", [code, pixTxid, pixPayload, id]);
    for (const item of draftItems) {
      await tx.run(
        `INSERT INTO order_items (order_id, product_id, name, image_url, unit_price_cents, quantity, notes, options_json, line_total_cents)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          item.productId,
          item.name,
          item.imageUrl,
          item.unitPriceCents,
          item.quantity,
          item.notes,
          JSON.stringify(item.options),
          item.lineTotalCents
        ]
      );
    }
    const initialNote = method === "pix" ? "Pedido criado \u2014 aguardando pagamento via PIX." : method === "cash" ? `Pedido recebido \u2014 pagamento em dinheiro ${isDelivery ? "na entrega" : "na retirada"}.` : `Pedido recebido \u2014 pagamento no cart\xE3o ${isDelivery ? "na entrega" : "na retirada"}.`;
    await addHistory(tx, id, status, initialNote, timestamp);
    return id;
  });
  const row = await getRawOrderById(db, orderId);
  if (!row) throw notFound("Pedido n\xE3o encontrado ap\xF3s cria\xE7\xE3o.");
  return { token, code: row.code, order: await toOrderDto(db, row, settings) };
}
async function getPublicOrder(db, token) {
  const row = await getRawOrderByToken(db, token);
  if (!row) notFound("Pedido n\xE3o encontrado. Confira o link ou fale com a loja.");
  return toOrderDto(db, row, await getSettings(db));
}
async function getAdminOrder(db, id) {
  const row = await getRawOrderById(db, id);
  if (!row) notFound("Pedido n\xE3o encontrado.");
  return toOrderDto(db, row, await getSettings(db));
}
async function listAdminOrders(db, filters = {}) {
  const where = [];
  const params = [];
  const group = filters.group ?? "all";
  if (group === "pending_pix") {
    where.push("status = 'payment_review'");
  } else if (group === "awaiting_pix") {
    where.push("status = 'awaiting_payment'");
  } else if (group === "active") {
    where.push("status IN ('received','preparing','out_for_delivery','ready_for_pickup')");
  } else if (group === "done") {
    where.push("status IN ('delivered','picked_up')");
  } else if (group === "cancelled") {
    where.push("status = 'cancelled'");
  }
  const q = (filters.q ?? "").trim();
  if (q) {
    const like = `%${q.replace(/[%_]/g, "").toLowerCase()}%`;
    where.push("(LOWER(code) LIKE ? OR LOWER(customer_name) LIKE ? OR LOWER(customer_phone) LIKE ?)");
    params.push(like, like, like);
  }
  const sql = `SELECT * FROM orders ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY created_at DESC, id DESC LIMIT 200`;
  const rows = await db.all(sql, params);
  const settings = await getSettings(db);
  return Promise.all(rows.map((row) => toOrderDto(db, row, settings)));
}
async function getAdminSummary(db) {
  const now = /* @__PURE__ */ new Date();
  const dateLabel = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    weekday: "long",
    day: "2-digit",
    month: "long"
  }).format(now);
  const localDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(now);
  const startIso = (/* @__PURE__ */ new Date(`${localDate}T00:00:00-03:00`)).toISOString();
  const endIso = new Date(new Date(startIso).getTime() + 24 * 60 * 60 * 1e3).toISOString();
  const ordersToday = await db.get(
    "SELECT COUNT(*) AS count FROM orders WHERE created_at >= ? AND created_at < ?",
    [startIso, endIso]
  );
  const paidRevenue = await db.get(
    "SELECT COALESCE(SUM(total_cents), 0) AS total FROM orders WHERE payment_status = 'paid' AND paid_at IS NOT NULL AND paid_at >= ? AND paid_at < ? AND status != 'cancelled'",
    [startIso, endIso]
  );
  const active = await db.get(
    "SELECT COUNT(*) AS count FROM orders WHERE status IN ('received','preparing','out_for_delivery','ready_for_pickup')"
  );
  const pendingPix = await db.get("SELECT COUNT(*) AS count FROM orders WHERE status = 'payment_review'");
  const awaitingPix = await db.get("SELECT COUNT(*) AS count FROM orders WHERE status = 'awaiting_payment'");
  const ticket = await db.get(
    "SELECT COALESCE(AVG(total_cents), 0) AS average FROM orders WHERE created_at >= ? AND created_at < ? AND status != 'cancelled'",
    [startIso, endIso]
  );
  const topProducts = await db.all(
    `SELECT oi.name AS name, SUM(oi.quantity) AS quantity
     FROM order_items oi JOIN orders o ON o.id = oi.order_id
     WHERE o.created_at >= ? AND o.created_at < ? AND o.status != 'cancelled'
     GROUP BY oi.name ORDER BY SUM(oi.quantity) DESC, oi.name ASC LIMIT 5`,
    [startIso, endIso]
  );
  const settings = await getSettings(db);
  const recentRows = await db.all("SELECT * FROM orders ORDER BY created_at DESC, id DESC LIMIT 8");
  const recentOrders = await Promise.all(recentRows.map((row) => toOrderDto(db, row, settings)));
  return {
    dateLabel,
    ordersToday: Number(ordersToday?.count ?? 0),
    paidRevenueTodayCents: Number(paidRevenue?.total ?? 0),
    activeOrders: Number(active?.count ?? 0),
    pendingPixCount: Number(pendingPix?.count ?? 0),
    awaitingPaymentCount: Number(awaitingPix?.count ?? 0),
    averageTicketCents: Math.round(Number(ticket?.average ?? 0)),
    topProducts: topProducts.map((p) => ({ name: p.name, quantity: Number(p.quantity) })),
    recentOrders
  };
}
async function customerMarkPixPaid(db, token) {
  const row = await getRawOrderByToken(db, token);
  if (!row) notFound("Pedido n\xE3o encontrado.");
  if (row.payment_method !== "pix") {
    throw conflict("Este pedido n\xE3o usa pagamento via PIX.", "NOT_PIX");
  }
  if (row.status === "payment_review") {
    return toOrderDto(db, row, await getSettings(db));
  }
  if (row.status === "cancelled") {
    throw conflict("Este pedido foi cancelado. Fale com a loja se j\xE1 realizou o pagamento.", "ORDER_CANCELLED");
  }
  if (row.status === "awaiting_payment") {
    const timestamp = nowIso();
    await db.tx(async (tx) => {
      await tx.run("UPDATE orders SET status = 'payment_review', payment_status = 'review', updated_at = ? WHERE id = ?", [
        timestamp,
        row.id
      ]);
      await addHistory(tx, row.id, "payment_review", "Cliente informou o pagamento via PIX \u2014 aguardando confer\xEAncia da loja.", timestamp);
    });
    return getPublicOrder(db, token);
  }
  return toOrderDto(db, row, await getSettings(db));
}
function allowedNextStatuses(row) {
  switch (row.status) {
    case "awaiting_payment":
    case "payment_review":
      return ["cancelled"];
    case "received":
      return ["preparing", "cancelled"];
    case "preparing":
      return [row.fulfillment === "delivery" ? "out_for_delivery" : "ready_for_pickup", "cancelled"];
    case "out_for_delivery":
      return ["delivered", "cancelled"];
    case "ready_for_pickup":
      return ["picked_up", "cancelled"];
    default:
      return [];
  }
}
function defaultStatusNote(status) {
  switch (status) {
    case "preparing":
      return "Pedido em preparo.";
    case "out_for_delivery":
      return "Pedido saiu para entrega.";
    case "ready_for_pickup":
      return "Pedido pronto para retirada.";
    case "delivered":
      return "Pedido entregue.";
    case "picked_up":
      return "Pedido retirado.";
    case "cancelled":
      return "Pedido cancelado pela loja.";
    default:
      return STATUS_LABELS[status];
  }
}
async function updateOrderStatus(db, id, status, note = "") {
  const row = await getRawOrderById(db, id);
  if (!row) notFound("Pedido n\xE3o encontrado.");
  const allowed = allowedNextStatuses(row);
  if (!allowed.includes(status)) {
    throw conflict(
      `N\xE3o \xE9 poss\xEDvel alterar o pedido de "${STATUS_LABELS[row.status]}" para "${STATUS_LABELS[status]}".`,
      "INVALID_TRANSITION"
    );
  }
  const timestamp = nowIso();
  const cleanNote = note.trim();
  const historyNote = status === "cancelled" ? cleanNote ? `Cancelado: ${cleanNote}` : defaultStatusNote(status) : cleanNote || defaultStatusNote(status);
  await db.tx(async (tx) => {
    let paymentStatus = row.payment_status;
    let paidAt = row.paid_at;
    if (status === "delivered" || status === "picked_up") {
      if (paymentStatus !== "paid") {
        paymentStatus = "paid";
        paidAt = timestamp;
      }
    }
    await tx.run("UPDATE orders SET status = ?, payment_status = ?, paid_at = ?, updated_at = ? WHERE id = ?", [
      status,
      paymentStatus,
      paidAt,
      timestamp,
      id
    ]);
    await addHistory(tx, id, status, historyNote, timestamp);
  });
  return getAdminOrder(db, id);
}
async function updateOrderPayment(db, id, action) {
  const row = await getRawOrderById(db, id);
  if (!row) notFound("Pedido n\xE3o encontrado.");
  const timestamp = nowIso();
  if (action === "reject") {
    if (row.payment_method !== "pix") {
      throw conflict("Apenas pedidos com PIX podem ter o pagamento devolvido para confer\xEAncia.", "NOT_PIX");
    }
    if (row.status !== "payment_review") {
      throw conflict('S\xF3 \xE9 poss\xEDvel devolver para "Aguardando pagamento" pedidos com PIX em confer\xEAncia.', "INVALID_PAYMENT_STATE");
    }
    await db.tx(async (tx) => {
      await tx.run("UPDATE orders SET status = 'awaiting_payment', payment_status = 'pending', updated_at = ? WHERE id = ?", [
        timestamp,
        id
      ]);
      await addHistory(tx, id, "awaiting_payment", "Pagamento PIX n\xE3o localizado. Pedido voltou para aguardar pagamento.", timestamp);
    });
    return getAdminOrder(db, id);
  }
  if (row.payment_status === "paid") {
    return getAdminOrder(db, id);
  }
  if (row.status === "cancelled" || row.status === "delivered" || row.status === "picked_up") {
    throw conflict("N\xE3o \xE9 poss\xEDvel confirmar o pagamento de um pedido cancelado ou finalizado.", "INVALID_PAYMENT_STATE");
  }
  await db.tx(async (tx) => {
    if (row.payment_method === "pix") {
      if (!PIX_WAITING_STATUSES.includes(row.status)) {
        throw conflict("Este pedido n\xE3o est\xE1 aguardando confer\xEAncia de PIX.", "INVALID_PAYMENT_STATE");
      }
      await tx.run("UPDATE orders SET status = 'received', payment_status = 'paid', paid_at = ?, updated_at = ? WHERE id = ?", [
        timestamp,
        timestamp,
        id
      ]);
      await addHistory(tx, id, "received", "Pagamento PIX confirmado pela loja. Pedido recebido.", timestamp);
    } else {
      await tx.run("UPDATE orders SET payment_status = 'paid', paid_at = ?, updated_at = ? WHERE id = ?", [
        timestamp,
        timestamp,
        id
      ]);
      await addHistory(
        tx,
        id,
        row.status,
        row.payment_method === "cash" ? "Pagamento em dinheiro confirmado pela loja." : "Pagamento no cart\xE3o confirmado pela loja.",
        timestamp
      );
    }
  });
  return getAdminOrder(db, id);
}

// server/rate-limit.ts
function createRateLimiter(db, enabled) {
  const memory = /* @__PURE__ */ new Map();
  let lastCleanup = 0;
  const consumeInMemory = (key, limit, windowMs, now) => {
    const current = memory.get(key);
    if (!current || current.resetAt <= now) {
      memory.set(key, { count: 1, resetAt: now + windowMs });
      if (memory.size > 5e3) {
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
    async consume(key, limit, windowMs) {
      if (!enabled) return true;
      const now = Date.now();
      const nowIso2 = new Date(now).toISOString();
      const resetAtIso = new Date(now + windowMs).toISOString();
      try {
        const row = await db.get(
          `INSERT INTO rate_limits (key, count, reset_at) VALUES (?, 1, ?)
           ON CONFLICT (key) DO UPDATE SET
             count = CASE WHEN rate_limits.reset_at <= ? THEN 1 ELSE rate_limits.count + 1 END,
             reset_at = CASE WHEN rate_limits.reset_at <= ? THEN ? ELSE rate_limits.reset_at END
           RETURNING count`,
          [key, resetAtIso, nowIso2, nowIso2, resetAtIso]
        );
        if (now - lastCleanup > 6e4) {
          lastCleanup = now;
          void db.run("DELETE FROM rate_limits WHERE reset_at <= ?", [nowIso2]).catch(() => void 0);
        }
        return Number(row?.count ?? 1) <= limit;
      } catch (error) {
        console.error("[rate-limit] falha ao consultar o banco; usando fallback em mem\xF3ria:", error.message);
        return consumeInMemory(key, limit, windowMs, now);
      }
    }
  };
}

// server/validation.ts
import { z } from "zod";
var ORDER_STATUSES = [
  "awaiting_payment",
  "payment_review",
  "received",
  "preparing",
  "out_for_delivery",
  "ready_for_pickup",
  "delivered",
  "picked_up",
  "cancelled"
];
var PAYMENT_METHODS = ["pix", "cash", "card"];
var FULFILLMENTS = ["delivery", "pickup"];
function parseInput(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message
    }));
    throw new HttpError(422, issues[0]?.message ?? "Dados inv\xE1lidos.", "VALIDATION_ERROR", issues);
  }
  return result.data;
}
var timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
var loginIdentifierSchema = z.string().trim().min(2, "Informe seu usu\xE1rio ou e-mail.").max(120, "Usu\xE1rio muito longo.").regex(/^[A-Za-z0-9._@+-]+$/, "Use apenas letras, n\xFAmeros, ponto, h\xEDfen, sublinhado, + ou @.");
var loginSchema = z.object({
  identifier: loginIdentifierSchema,
  password: z.string().min(1, "Informe a senha.").max(200)
});
var changeUsernameSchema = z.object({
  currentPassword: z.string().min(1, "Informe a senha atual."),
  newUsername: loginIdentifierSchema
});
var changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Informe a senha atual."),
  newPassword: z.string().min(8, "A nova senha precisa ter pelo menos 8 caracteres.").max(120)
});
var categoryInputSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome da categoria.").max(40, "Nome muito longo."),
  description: z.string().trim().max(180, "Descri\xE7\xE3o muito longa.").default(""),
  sortOrder: z.number().int().min(0).max(999).default(0),
  active: z.boolean().default(true)
});
var optionInputSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do adicional.").max(50),
  priceCents: z.number().int().min(0, "Pre\xE7o inv\xE1lido.").max(999990),
  active: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(999).default(0)
});
var optionGroupInputSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do grupo de op\xE7\xF5es.").max(50),
  minSelected: z.number().int().min(0).max(20),
  maxSelected: z.number().int().min(1, "O m\xE1ximo deve ser pelo menos 1.").max(20),
  sortOrder: z.number().int().min(0).max(999).default(0),
  options: z.array(optionInputSchema).min(1, "Cada grupo precisa de pelo menos uma op\xE7\xE3o.").max(20)
}).superRefine((group, ctx) => {
  if (group.minSelected > group.maxSelected) {
    ctx.addIssue({ code: "custom", message: "O m\xEDnimo de escolhas n\xE3o pode ser maior que o m\xE1ximo.", path: ["minSelected"] });
  }
  if (group.minSelected > group.options.length) {
    ctx.addIssue({ code: "custom", message: "O m\xEDnimo de escolhas \xE9 maior que o n\xFAmero de op\xE7\xF5es.", path: ["minSelected"] });
  }
});
var imageUrlSchema = z.preprocess(
  (value) => typeof value === "string" && value.trim() === "" ? null : value,
  z.string().trim().max(600, "URL de imagem muito longa.").refine(
    (value) => /^(https:\/\/|\/(images|uploads)\/).+/.test(value),
    "Use uma imagem enviada ou uma URL https v\xE1lida."
  ).nullable()
);
var productInputSchema = z.object({
  categoryId: z.number().int().positive("Escolha uma categoria."),
  name: z.string().trim().min(2, "Informe o nome do produto.").max(80, "Nome muito longo."),
  description: z.string().trim().max(320, "Descri\xE7\xE3o muito longa.").default(""),
  priceCents: z.number().int().min(0, "Pre\xE7o inv\xE1lido.").max(999990, "Pre\xE7o muito alto."),
  promoPriceCents: z.number().int().min(0).max(999990).nullable().default(null),
  imageUrl: imageUrlSchema.default(null),
  includes: z.string().trim().max(160, "Texto de itens inclusos muito longo.").default(""),
  active: z.boolean().default(true),
  available: z.boolean().default(true),
  featured: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(999).default(0),
  optionGroups: z.array(optionGroupInputSchema).max(6, "M\xE1ximo de 6 grupos de op\xE7\xF5es.").default([])
}).superRefine((product, ctx) => {
  if (product.promoPriceCents !== null) {
    if (product.promoPriceCents <= 0) {
      ctx.addIssue({ code: "custom", message: "O pre\xE7o promocional deve ser maior que zero.", path: ["promoPriceCents"] });
    } else if (product.promoPriceCents >= product.priceCents) {
      ctx.addIssue({
        code: "custom",
        message: "O pre\xE7o promocional deve ser menor que o pre\xE7o normal.",
        path: ["promoPriceCents"]
      });
    }
  }
});
var zoneInputSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do bairro/regi\xE3o.").max(70, "Nome muito longo."),
  feeCents: z.number().int().min(0, "Taxa inv\xE1lida.").max(99990, "Taxa muito alta."),
  etaMinMinutes: z.number().int().min(5, "Tempo m\xEDnimo inv\xE1lido.").max(240),
  etaMaxMinutes: z.number().int().min(5, "Tempo m\xE1ximo inv\xE1lido.").max(360),
  active: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(999).default(0)
}).superRefine((zone, ctx) => {
  if (zone.etaMaxMinutes < zone.etaMinMinutes) {
    ctx.addIssue({ code: "custom", message: "O tempo m\xE1ximo deve ser maior ou igual ao m\xEDnimo.", path: ["etaMaxMinutes"] });
  }
});
var hourSchema = z.object({
  day: z.number().int().min(0).max(6),
  closed: z.boolean(),
  open: z.string().regex(timeRegex, "Hor\xE1rio de abertura inv\xE1lido."),
  close: z.string().regex(timeRegex, "Hor\xE1rio de fechamento inv\xE1lido.")
}).superRefine((hour, ctx) => {
  if (!hour.closed && hour.open === hour.close) {
    ctx.addIssue({ code: "custom", message: "Hor\xE1rio de abertura e fechamento n\xE3o podem ser iguais.", path: ["close"] });
  }
});
var whatsappSchema = z.string().trim().transform((value) => onlyDigits(value)).refine((value) => value === "" || value.length >= 10 && value.length <= 13, "WhatsApp inv\xE1lido. Use DDD + n\xFAmero.").default("");
var settingsSchema = z.object({
  store: z.object({
    name: z.string().trim().min(2, "Informe o nome da loja.").max(60),
    tagline: z.string().trim().min(2, "Informe a frase de destaque.").max(180),
    description: z.string().trim().min(2, "Informe a descri\xE7\xE3o da loja.").max(500),
    whatsapp: whatsappSchema,
    addressLine: z.string().trim().min(2, "Informe o endere\xE7o/cidade.").max(160),
    city: z.string().trim().min(2, "Informe a cidade.").max(80),
    state: z.string().trim().length(2, "Use a sigla do estado (ex.: RJ).").transform((v) => v.toUpperCase()),
    instagram: z.string().trim().max(80).refine((value) => value === "" || /^@?[A-Za-z0-9._]+$/.test(value), "Instagram inv\xE1lido.").default("")
  }),
  hours: z.array(hourSchema).length(7, "Informe os hor\xE1rios dos 7 dias da semana.").superRefine((hours, ctx) => {
    const days = new Set(hours.map((h) => h.day));
    if (days.size !== 7) ctx.addIssue({ code: "custom", message: "Informe cada dia da semana uma \xFAnica vez." });
  }),
  manualStatus: z.enum(["auto", "open", "closed"]),
  delivery: z.object({
    enabled: z.boolean(),
    pickupEnabled: z.boolean(),
    minOrderCents: z.number().int().min(0, "Pedido m\xEDnimo inv\xE1lido.").max(999990),
    pickupAddress: z.string().trim().min(2, "Informe o endere\xE7o de retirada.").max(200),
    pickupInstructions: z.string().trim().max(400, "Instru\xE7\xF5es muito longas.").default("")
  }),
  payments: z.object({
    pixEnabled: z.boolean(),
    cashEnabled: z.boolean(),
    cardEnabled: z.boolean(),
    pix: z.object({
      keyType: z.literal("cpf"),
      key: z.string().trim().transform((value) => onlyDigits(value)).refine((value) => value.length === 11, "A chave PIX deve ser um CPF com 11 d\xEDgitos."),
      beneficiary: z.string().trim().min(2, "Informe o nome do recebedor.").max(80),
      city: z.string().trim().min(2, "Informe a cidade da conta PIX.").max(40).transform((v) => v.toUpperCase())
    })
  }),
  demoData: z.boolean().default(true)
});
var addressSchema = z.object({
  cep: z.string().transform((value) => onlyDigits(value)).refine((value) => value.length === 8, "Informe um CEP v\xE1lido com 8 d\xEDgitos."),
  street: z.string().trim().min(2, "Informe a rua.").max(140),
  number: z.string().trim().min(1, "Informe o n\xFAmero.").max(30),
  complement: z.string().trim().max(100).default(""),
  neighborhoodName: z.string().trim().min(2, "Informe o bairro.").max(100),
  city: z.string().trim().min(2, "Informe a cidade.").max(80),
  state: z.string().trim().length(2, "UF inv\xE1lida.").transform((v) => v.toUpperCase()),
  reference: z.string().trim().max(160).default("")
});
var createOrderSchema = z.object({
  customer: z.object({
    name: z.string().trim().min(2, "Informe seu nome completo.").max(90, "Nome muito longo."),
    phone: z.string().transform((value) => onlyDigits(value)).refine((value) => value.length >= 10 && value.length <= 11, "Informe um WhatsApp com DDD.")
  }),
  fulfillment: z.enum(FULFILLMENTS),
  zoneId: z.number().int().positive().nullable().default(null),
  address: addressSchema.nullable().default(null),
  paymentMethod: z.enum(PAYMENT_METHODS),
  changeForCents: z.number().int().min(0).max(999990).nullable().default(null),
  cardType: z.enum(["debit", "credit"]).nullable().default(null),
  notes: z.string().trim().max(400, "Observa\xE7\xE3o muito longa.").default(""),
  items: z.array(
    z.object({
      productId: z.number().int().positive(),
      quantity: z.number().int().min(1, "Quantidade inv\xE1lida.").max(50, "Quantidade m\xE1xima por item: 50."),
      notes: z.string().trim().max(160, "Observa\xE7\xE3o do item muito longa.").default(""),
      optionIds: z.array(z.number().int().positive()).max(30).default([])
    })
  ).min(1, "Sua sacola est\xE1 vazia.").max(60, "Pedido muito grande. Fale com a loja.")
}).superRefine((order, ctx) => {
  if (order.fulfillment === "delivery") {
    if (!order.address) {
      ctx.addIssue({ code: "custom", message: "Informe o endere\xE7o de entrega.", path: ["address"] });
    }
    if (!order.zoneId) {
      ctx.addIssue({ code: "custom", message: "Escolha o bairro de entrega.", path: ["zoneId"] });
    }
  }
  if (order.fulfillment === "pickup") {
    const hasDeliveryData = order.zoneId !== null || order.address !== null;
    if (hasDeliveryData) {
    }
  }
  if (order.paymentMethod === "card" && !order.cardType) {
    ctx.addIssue({ code: "custom", message: "Escolha d\xE9bito ou cr\xE9dito.", path: ["cardType"] });
  }
  if (order.paymentMethod !== "card" && order.cardType !== null) {
    ctx.addIssue({ code: "custom", message: "Tipo de cart\xE3o inv\xE1lido para esta forma de pagamento.", path: ["cardType"] });
  }
  if (order.paymentMethod !== "cash" && order.changeForCents !== null) {
    ctx.addIssue({ code: "custom", message: "Troco s\xF3 se aplica a pagamentos em dinheiro.", path: ["changeForCents"] });
  }
});
var statusUpdateSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  note: z.string().trim().max(240, "Observa\xE7\xE3o muito longa.").default("")
});
var paymentActionSchema = z.object({
  action: z.enum(["confirm", "reject"])
});

// server/app.ts
function asyncHandler(handler2) {
  return (req, res, next) => {
    Promise.resolve(handler2(req, res, next)).catch(next);
  };
}
function parseId(value) {
  const raw = Array.isArray(value) ? value[0] : value;
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, "Identificador inv\xE1lido.", "INVALID_ID");
  return id;
}
function isSecureRequest(req) {
  return req.secure || req.headers["x-forwarded-proto"] === "https";
}
function publicSettings(settings) {
  return {
    ...settings,
    payments: {
      pixEnabled: settings.payments.pixEnabled,
      cashEnabled: settings.payments.cashEnabled,
      cardEnabled: settings.payments.cardEnabled
    }
  };
}
async function publicStorePayload(db) {
  const [settings, zones, categories, products] = await Promise.all([
    getSettings(db),
    listZones(db, false),
    listCategories(db, false),
    listProducts(db, { publicOnly: true })
  ]);
  const deliveryEta = zones.length ? {
    minMinutes: Math.min(...zones.map((zone) => zone.etaMinMinutes)),
    maxMinutes: Math.max(...zones.map((zone) => zone.etaMaxMinutes))
  } : null;
  return {
    settings: publicSettings(settings),
    state: computeStoreState(settings),
    categories,
    products,
    zones,
    deliveryEta
  };
}
var upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 }
});
var IMAGE_TYPES = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp"
};
function detectImageMime(buffer) {
  if (buffer.length >= 3 && buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255) return "image/jpeg";
  if (buffer.length >= 8 && buffer[0] === 137 && buffer[1] === 80 && buffer[2] === 78 && buffer[3] === 71 && buffer[4] === 13 && buffer[5] === 10 && buffer[6] === 26 && buffer[7] === 10) {
    return "image/png";
  }
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP") {
    return "image/webp";
  }
  return null;
}
var PRODUCTION_CSP = "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self' https://vlibras.gov.br https://*.vlibras.gov.br https://cdn.jsdelivr.net/gh/spbgovbr-vlibras/vlibras-portal@v7.12.3/; connect-src 'self' https://viacep.com.br https://vlibras.gov.br https://*.vlibras.gov.br; frame-src https://vlibras.gov.br https://*.vlibras.gov.br; media-src 'self' https://vlibras.gov.br https://*.vlibras.gov.br; font-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";
function createApp(options) {
  const { db } = options;
  const distDir = options.distDir ?? config.distDir;
  const serveFrontend = options.serveFrontend ?? true;
  const limiter = createRateLimiter(db, options.rateLimit ?? true);
  const dummyHash = hashPassword("mg-login-timing-equalizer");
  const checkRateLimit = async (key, limit, windowMs) => limiter.consume(key, limit, windowMs);
  const clientIp = (req) => req.ip ?? req.socket.remoteAddress ?? "unknown";
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.isProduction ? 1 : "loopback");
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    if (config.isProduction) {
      res.setHeader("Content-Security-Policy", PRODUCTION_CSP);
    }
    next();
  });
  app.use((req, res, next) => {
    if (req.path.startsWith("/api/admin") || req.path.startsWith("/api/auth") || req.path.startsWith("/api/orders")) {
      res.setHeader("Cache-Control", "no-store");
    }
    next();
  });
  app.get(
    "/uploads/:filename",
    asyncHandler(async (req, res) => {
      if (!await checkRateLimit(`uploads:${clientIp(req)}`, 600, 5 * 60 * 1e3)) {
        throw new HttpError(429, "Muitas requisi\xE7\xF5es em pouco tempo. Aguarde alguns minutos.", "RATE_LIMITED");
      }
      const filename = String(req.params.filename ?? "");
      const row = await db.get(
        "SELECT mime_type, data FROM uploads WHERE filename = ?",
        [filename]
      );
      if (!row) {
        res.status(404).end();
        return;
      }
      res.setHeader("Content-Type", row.mime_type);
      res.setHeader("Cache-Control", "public, max-age=604800, s-maxage=604800, immutable");
      res.send(Buffer.from(row.data, "base64"));
    })
  );
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, time: (/* @__PURE__ */ new Date()).toISOString() });
  });
  app.get(
    "/api/store",
    asyncHandler(async (req, res) => {
      if (!await checkRateLimit(`store:${clientIp(req)}`, 300, 5 * 60 * 1e3)) {
        throw new HttpError(429, "Muitas requisi\xE7\xF5es em pouco tempo. Aguarde alguns minutos.", "RATE_LIMITED");
      }
      res.json(await publicStorePayload(db));
    })
  );
  app.post(
    "/api/orders",
    asyncHandler(async (req, res) => {
      if (!await checkRateLimit(`order:${clientIp(req)}`, 120, 10 * 60 * 1e3)) {
        throw new HttpError(429, "Muitos pedidos em pouco tempo. Aguarde alguns minutos e tente novamente.", "RATE_LIMITED");
      }
      const input = parseInput(createOrderSchema, req.body);
      const settings = await getSettings(db);
      const result = await createOrder(db, settings, input);
      res.status(201).json({ token: result.token, code: result.code });
    })
  );
  app.get(
    "/api/orders/:token",
    asyncHandler(async (req, res) => {
      if (!await checkRateLimit(`order-view:${clientIp(req)}`, 240, 10 * 60 * 1e3)) {
        throw new HttpError(429, "Muitas requisi\xE7\xF5es em pouco tempo. Aguarde alguns minutos.", "RATE_LIMITED");
      }
      const token = String(req.params.token ?? "");
      const order = await getPublicOrder(db, token);
      res.json(order);
    })
  );
  app.post(
    "/api/orders/:token/pix-paid",
    asyncHandler(async (req, res) => {
      if (!await checkRateLimit(`pix-paid:${clientIp(req)}`, 20, 10 * 60 * 1e3)) {
        throw new HttpError(429, "Muitas requisi\xE7\xF5es em pouco tempo. Aguarde alguns minutos.", "RATE_LIMITED");
      }
      const token = String(req.params.token ?? "");
      const order = await customerMarkPixPaid(db, token);
      res.json(order);
    })
  );
  app.post(
    "/api/auth/login",
    asyncHandler(async (req, res) => {
      if (!await checkRateLimit(`login:${clientIp(req)}`, 20, 15 * 60 * 1e3)) {
        throw new HttpError(429, "Muitas tentativas de login. Aguarde alguns minutos.", "RATE_LIMITED");
      }
      const { identifier, password } = parseInput(loginSchema, req.body);
      const admin = await findAdminByLogin(db, identifier);
      const passwordMatches = verifyPassword(password, admin?.passwordHash ?? dummyHash);
      if (!admin || !passwordMatches) {
        throw new HttpError(401, "Usu\xE1rio ou senha inv\xE1lidos.", "INVALID_CREDENTIALS");
      }
      const token = await createSession(db, admin.id, config.sessionDays);
      res.cookie(config.sessionCookie, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: isSecureRequest(req),
        path: "/",
        maxAge: config.sessionDays * 24 * 60 * 60 * 1e3
      });
      res.json({ admin: { id: admin.id, name: admin.name, email: admin.email } });
    })
  );
  app.post(
    "/api/auth/logout",
    asyncHandler(async (req, res) => {
      const token = req.cookies?.[config.sessionCookie];
      if (typeof token === "string") await deleteSession(db, token);
      res.clearCookie(config.sessionCookie, { path: "/", httpOnly: true, sameSite: "lax" });
      res.json({ ok: true });
    })
  );
  const requireAdmin = asyncHandler(async (req, res, next) => {
    const token = req.cookies?.[config.sessionCookie];
    const admin = typeof token === "string" ? await getAdminBySessionToken(db, token) : null;
    if (!admin) {
      throw new HttpError(401, "Sua sess\xE3o expirou. Entre novamente.", "UNAUTHORIZED");
    }
    res.locals.admin = admin;
    next();
  });
  app.get("/api/auth/me", requireAdmin, (_req, res) => {
    res.json({ admin: res.locals.admin });
  });
  app.post(
    "/api/auth/change-username",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const admin = res.locals.admin;
      const { currentPassword, newUsername } = parseInput(changeUsernameSchema, req.body);
      const stored = await findAdminByLogin(db, admin.email);
      if (!stored || !verifyPassword(currentPassword, stored.passwordHash)) {
        throw new HttpError(400, "A senha atual est\xE1 incorreta.", "INVALID_PASSWORD");
      }
      const login = newUsername.trim().toLowerCase();
      const existing = await findAdminByLogin(db, login);
      if (existing && existing.id !== admin.id) {
        throw new HttpError(409, "Este usu\xE1rio j\xE1 est\xE1 em uso.", "USERNAME_TAKEN");
      }
      await updateAdminLogin(db, admin.id, login);
      await deleteAdminSessions(db, admin.id);
      const token = await createSession(db, admin.id, config.sessionDays);
      res.cookie(config.sessionCookie, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: isSecureRequest(req),
        path: "/",
        maxAge: config.sessionDays * 24 * 60 * 60 * 1e3
      });
      res.json({ ok: true, admin: { ...admin, email: login } });
    })
  );
  app.post(
    "/api/auth/change-password",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const admin = res.locals.admin;
      const { currentPassword, newPassword } = parseInput(changePasswordSchema, req.body);
      const stored = await findAdminByLogin(db, admin.email);
      if (!stored || !verifyPassword(currentPassword, stored.passwordHash)) {
        throw new HttpError(400, "A senha atual est\xE1 incorreta.", "INVALID_PASSWORD");
      }
      await updateAdminPassword(db, admin.id, hashPassword(newPassword));
      await deleteAdminSessions(db, admin.id);
      const token = await createSession(db, admin.id, config.sessionDays);
      res.cookie(config.sessionCookie, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: isSecureRequest(req),
        path: "/",
        maxAge: config.sessionDays * 24 * 60 * 60 * 1e3
      });
      res.json({ ok: true });
    })
  );
  app.get(
    "/api/admin/bootstrap",
    requireAdmin,
    asyncHandler(async (_req, res) => {
      const [settings, categories, products, zones] = await Promise.all([
        getSettings(db),
        listCategories(db, true),
        listProducts(db),
        listZones(db, true)
      ]);
      const payload = {
        settings,
        state: computeStoreState(settings),
        categories,
        products,
        zones,
        admin: res.locals.admin
      };
      res.json(payload);
    })
  );
  app.put(
    "/api/admin/settings",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const input = parseInput(settingsSchema, req.body);
      const settings = await saveSettings(db, input);
      res.json({ settings, state: computeStoreState(settings) });
    })
  );
  app.get(
    "/api/admin/summary",
    requireAdmin,
    asyncHandler(async (_req, res) => {
      res.json(await getAdminSummary(db));
    })
  );
  app.get(
    "/api/admin/orders",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const allowedGroups = ["all", "pending_pix", "awaiting_pix", "active", "done", "cancelled"];
      const rawGroup = typeof req.query.group === "string" ? req.query.group : "all";
      const group = allowedGroups.includes(rawGroup) ? rawGroup : "all";
      const q = typeof req.query.q === "string" ? req.query.q : "";
      res.json({ orders: await listAdminOrders(db, { group, q }) });
    })
  );
  app.get(
    "/api/admin/orders/:id",
    requireAdmin,
    asyncHandler(async (req, res) => {
      res.json(await getAdminOrder(db, parseId(req.params.id)));
    })
  );
  app.patch(
    "/api/admin/orders/:id/status",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const input = parseInput(statusUpdateSchema, req.body);
      res.json(await updateOrderStatus(db, parseId(req.params.id), input.status, input.note));
    })
  );
  app.post(
    "/api/admin/orders/:id/payment",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const input = parseInput(paymentActionSchema, req.body);
      res.json(await updateOrderPayment(db, parseId(req.params.id), input.action));
    })
  );
  app.post(
    "/api/admin/categories",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const input = parseInput(categoryInputSchema, req.body);
      res.status(201).json(await createCategory(db, input));
    })
  );
  app.patch(
    "/api/admin/categories/:id",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const input = parseInput(categoryInputSchema, req.body);
      res.json(await updateCategory(db, parseId(req.params.id), input));
    })
  );
  app.delete(
    "/api/admin/categories/:id",
    requireAdmin,
    asyncHandler(async (req, res) => {
      await deleteCategory(db, parseId(req.params.id));
      res.json({ ok: true });
    })
  );
  app.post(
    "/api/admin/products",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const input = parseInput(productInputSchema, req.body);
      res.status(201).json(await createProduct(db, input));
    })
  );
  app.patch(
    "/api/admin/products/:id",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const input = parseInput(productInputSchema, req.body);
      res.json(await updateProduct(db, parseId(req.params.id), input));
    })
  );
  app.delete(
    "/api/admin/products/:id",
    requireAdmin,
    asyncHandler(async (req, res) => {
      await deleteProduct(db, parseId(req.params.id));
      res.json({ ok: true });
    })
  );
  app.post(
    "/api/admin/zones",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const input = parseInput(zoneInputSchema, req.body);
      res.status(201).json(await createZone(db, input));
    })
  );
  app.patch(
    "/api/admin/zones/:id",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const input = parseInput(zoneInputSchema, req.body);
      res.json(await updateZone(db, parseId(req.params.id), input));
    })
  );
  app.delete(
    "/api/admin/zones/:id",
    requireAdmin,
    asyncHandler(async (req, res) => {
      await deleteZone(db, parseId(req.params.id));
      res.json({ ok: true });
    })
  );
  app.post(
    "/api/admin/uploads",
    requireAdmin,
    (req, res, next) => {
      upload.single("file")(req, res, (error) => {
        if (error) next(error);
        else next();
      });
    },
    asyncHandler(async (req, res) => {
      const file = req.file;
      if (!file) throw new HttpError(400, "Selecione uma imagem para enviar.", "NO_FILE");
      const extension = IMAGE_TYPES[file.mimetype];
      if (!extension || detectImageMime(file.buffer) !== file.mimetype) {
        throw new HttpError(400, "Formato inv\xE1lido. Envie JPG, PNG ou WebP.", "INVALID_FILE_TYPE");
      }
      const filename = `${Date.now()}-${crypto2.randomBytes(6).toString("hex")}${extension}`;
      await db.run("INSERT INTO uploads (filename, mime_type, data, created_at) VALUES (?, ?, ?, ?)", [
        filename,
        file.mimetype,
        file.buffer.toString("base64"),
        nowIso()
      ]);
      res.status(201).json({ url: `/uploads/${filename}` });
    })
  );
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Rota n\xE3o encontrada." });
  });
  if (serveFrontend) {
    const indexHtml = path2.join(distDir, "index.html");
    if (fs.existsSync(indexHtml)) {
      app.use(express.static(distDir, { index: false, maxAge: "1h" }));
      app.use((req, res, next) => {
        if (req.method !== "GET" && req.method !== "HEAD") {
          next();
          return;
        }
        res.setHeader("Cache-Control", "no-cache");
        res.sendFile(indexHtml);
      });
    }
  }
  app.use((error, _req, res, _next) => {
    if (error instanceof HttpError) {
      res.status(error.status).json({ error: error.message, code: error.code, details: error.details });
      return;
    }
    if (error instanceof multer.MulterError) {
      const message = error.code === "LIMIT_FILE_SIZE" ? "A imagem \xE9 muito grande. Envie arquivos de at\xE9 5 MB." : "N\xE3o foi poss\xEDvel enviar a imagem.";
      res.status(400).json({ error: message, code: error.code });
      return;
    }
    if (error instanceof SyntaxError && "body" in error) {
      res.status(400).json({ error: "Os dados enviados est\xE3o em formato inv\xE1lido. Tente novamente.", code: "INVALID_JSON" });
      return;
    }
    console.error("[erro interno]", error);
    res.status(500).json({ error: "Tivemos um problema inesperado. Tente novamente em instantes.", code: "INTERNAL_ERROR" });
  });
  return app;
}

// server/vercel.ts
var appPromise = null;
async function getApp() {
  if (!appPromise) {
    appPromise = (async () => {
      const db = await openDatabase();
      await seedDatabase(db);
      return createApp({ db, serveFrontend: false, rateLimit: true });
    })().catch((error) => {
      appPromise = null;
      throw error;
    });
  }
  return appPromise;
}
async function handler(req, res) {
  try {
    const app = await getApp();
    app(
      req,
      res
    );
  } catch (error) {
    console.error("[api] falha ao inicializar o servidor", error);
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(
      JSON.stringify({
        error: "Tivemos um problema inesperado. Tente novamente em instantes.",
        code: "INTERNAL_ERROR"
      })
    );
  }
}
export {
  handler as default
};
