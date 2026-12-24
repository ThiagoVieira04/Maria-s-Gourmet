import type {
  AdminUser,
  CategoryDto,
  OptionDto,
  OptionGroupDto,
  ProductDto,
  StoreSettings,
  ZoneDto,
} from "../shared/types";
import { generateToken, nowIso, sha256, slugify, type Db } from "./db";
import { DEFAULT_SETTINGS } from "./seed";
import { conflict, notFound } from "./errors";
import type { CategoryInput, ProductInput, ZoneInput } from "./validation";

type CategoryRow = {
  id: number;
  name: string;
  slug: string;
  description: string;
  sort_order: number;
  active: number;
  created_at: string;
  updated_at: string;
};

type ProductRow = {
  id: number;
  category_id: number;
  name: string;
  description: string;
  price_cents: number;
  promo_price_cents: number | null;
  image_url: string | null;
  includes: string;
  active: number;
  available: number;
  featured: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

type GroupRow = {
  id: number;
  product_id: number;
  name: string;
  min_selected: number;
  max_selected: number;
  sort_order: number;
};

type OptionRow = {
  id: number;
  group_id: number;
  name: string;
  price_cents: number;
  active: number;
  sort_order: number;
};

type ZoneRow = {
  id: number;
  name: string;
  fee_cents: number;
  eta_min_minutes: number;
  eta_max_minutes: number;
  active: number;
  sort_order: number;
};

/* -------------------------------------------------------------------------- */
/* Configurações da loja                                                       */
/* -------------------------------------------------------------------------- */

export function getSettings(db: Db): StoreSettings {
  const row = db.prepare("SELECT data FROM settings WHERE id = 1").get() as { data: string } | undefined;
  if (!row) return structuredClone(DEFAULT_SETTINGS);
  const parsed = JSON.parse(row.data) as Partial<StoreSettings>;
  return {
    store: { ...DEFAULT_SETTINGS.store, ...(parsed.store ?? {}) },
    hours: parsed.hours ?? DEFAULT_SETTINGS.hours,
    manualStatus: parsed.manualStatus ?? DEFAULT_SETTINGS.manualStatus,
    delivery: { ...DEFAULT_SETTINGS.delivery, ...(parsed.delivery ?? {}) },
    payments: {
      ...DEFAULT_SETTINGS.payments,
      ...(parsed.payments ?? {}),
      pix: { ...DEFAULT_SETTINGS.payments.pix, ...(parsed.payments?.pix ?? {}) },
    },
    demoData: parsed.demoData ?? DEFAULT_SETTINGS.demoData,
  };
}

export function saveSettings(db: Db, settings: StoreSettings): StoreSettings {
  db.prepare(
    "INSERT INTO settings (id, data, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at",
  ).run(JSON.stringify(settings), nowIso());
  return getSettings(db);
}

/* -------------------------------------------------------------------------- */
/* Categorias                                                                  */
/* -------------------------------------------------------------------------- */

function mapCategory(row: CategoryRow): CategoryDto {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    sortOrder: row.sort_order,
    active: Boolean(row.active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listCategories(db: Db, includeInactive = false): CategoryDto[] {
  const where = includeInactive ? "" : "WHERE active = 1";
  const rows = db.prepare(`SELECT * FROM categories ${where} ORDER BY sort_order ASC, id ASC`).all() as unknown as CategoryRow[];
  return rows.map(mapCategory);
}

function uniqueCategorySlug(db: Db, base: string, excludeId?: number): string {
  const root = slugify(base);
  let candidate = root;
  let suffix = 2;
  for (;;) {
    const row = db.prepare("SELECT id FROM categories WHERE slug = ?").get(candidate) as { id: number } | undefined;
    if (!row || row.id === excludeId) return candidate;
    candidate = `${root}-${suffix}`;
    suffix += 1;
  }
}

export function createCategory(db: Db, input: CategoryInput): CategoryDto {
  const now = nowIso();
  const slug = uniqueCategorySlug(db, input.name);
  const info = db
    .prepare(
      "INSERT INTO categories (name, slug, description, sort_order, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .run(input.name, slug, input.description, input.sortOrder, input.active ? 1 : 0, now, now);
  const row = db.prepare("SELECT * FROM categories WHERE id = ?").get(Number(info.lastInsertRowid)) as unknown as CategoryRow;
  return mapCategory(row);
}

export function updateCategory(db: Db, id: number, input: CategoryInput): CategoryDto {
  const existing = db.prepare("SELECT * FROM categories WHERE id = ?").get(id) as unknown as CategoryRow | undefined;
  if (!existing) notFound("Categoria não encontrada.");
  const slug = uniqueCategorySlug(db, input.name, id);
  db.prepare(
    "UPDATE categories SET name = ?, slug = ?, description = ?, sort_order = ?, active = ?, updated_at = ? WHERE id = ?",
  ).run(input.name, slug, input.description, input.sortOrder, input.active ? 1 : 0, nowIso(), id);
  const row = db.prepare("SELECT * FROM categories WHERE id = ?").get(id) as unknown as CategoryRow;
  return mapCategory(row);
}

export function deleteCategory(db: Db, id: number): void {
  const existing = db.prepare("SELECT id FROM categories WHERE id = ?").get(id);
  if (!existing) notFound("Categoria não encontrada.");
  const products = db.prepare("SELECT COUNT(*) AS count FROM products WHERE category_id = ?").get(id) as { count: number };
  if (products.count > 0) {
    conflict("Esta categoria possui produtos. Mova ou exclua os produtos antes de removê-la.", "CATEGORY_HAS_PRODUCTS");
  }
  db.prepare("DELETE FROM categories WHERE id = ?").run(id);
}

/* -------------------------------------------------------------------------- */
/* Produtos e opções                                                           */
/* -------------------------------------------------------------------------- */

function mapOption(row: OptionRow): OptionDto {
  return {
    id: row.id,
    name: row.name,
    priceCents: row.price_cents,
    active: Boolean(row.active),
    sortOrder: row.sort_order,
  };
}

function getOptionGroups(db: Db, productId: number, publicOnly: boolean): OptionGroupDto[] {
  const groups = db
    .prepare("SELECT * FROM option_groups WHERE product_id = ? ORDER BY sort_order ASC, id ASC")
    .all(productId) as unknown as GroupRow[];
  return groups.map((group) => {
    const options = publicOnly
      ? (db
          .prepare("SELECT * FROM options WHERE group_id = ? AND active = 1 ORDER BY sort_order ASC, id ASC")
          .all(group.id) as unknown as OptionRow[])
      : (db.prepare("SELECT * FROM options WHERE group_id = ? ORDER BY sort_order ASC, id ASC").all(group.id) as unknown as OptionRow[]);
    return {
      id: group.id,
      name: group.name,
      minSelected: group.min_selected,
      maxSelected: group.max_selected,
      sortOrder: group.sort_order,
      options: options.map(mapOption),
    };
  });
}

function mapProduct(db: Db, row: ProductRow, publicOnly: boolean): ProductDto {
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
    optionGroups: getOptionGroups(db, row.id, publicOnly),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Lista produtos. No modo público, retorna apenas produtos exibidos (`active`)
 * de categorias ativas — incluindo os marcados como indisponíveis/esgotados.
 */
export function listProducts(db: Db, options: { publicOnly?: boolean } = {}): ProductDto[] {
  const publicOnly = options.publicOnly ?? false;
  const rows = publicOnly
    ? (db
        .prepare(
          `SELECT p.* FROM products p
           JOIN categories c ON c.id = p.category_id
           WHERE p.active = 1 AND c.active = 1
           ORDER BY c.sort_order ASC, c.id ASC, p.sort_order ASC, p.id ASC`,
        )
        .all() as unknown as ProductRow[])
    : (db
        .prepare(
          `SELECT p.* FROM products p
           JOIN categories c ON c.id = p.category_id
           ORDER BY c.sort_order ASC, c.id ASC, p.sort_order ASC, p.id ASC`,
        )
        .all() as unknown as ProductRow[]);
  return rows.map((row) => mapProduct(db, row, publicOnly));
}

function getProduct(db: Db, id: number): ProductDto | null {
  const row = db.prepare("SELECT * FROM products WHERE id = ?").get(id) as unknown as ProductRow | undefined;
  return row ? mapProduct(db, row, false) : null;
}

function replaceOptionGroups(db: Db, productId: number, groups: ProductInput["optionGroups"]): void {
  db.prepare("DELETE FROM option_groups WHERE product_id = ?").run(productId);
  const insertGroup = db.prepare(
    "INSERT INTO option_groups (product_id, name, min_selected, max_selected, sort_order) VALUES (?, ?, ?, ?, ?)",
  );
  const insertOption = db.prepare(
    "INSERT INTO options (group_id, name, price_cents, active, sort_order) VALUES (?, ?, ?, ?, ?)",
  );
  groups.forEach((group, groupIndex) => {
    const info = insertGroup.run(productId, group.name, group.minSelected, group.maxSelected, group.sortOrder ?? groupIndex);
    const groupId = Number(info.lastInsertRowid);
    group.options.forEach((option, optionIndex) => {
      insertOption.run(groupId, option.name, option.priceCents, option.active ? 1 : 0, option.sortOrder ?? optionIndex);
    });
  });
}

export function createProduct(db: Db, input: ProductInput): ProductDto {
  const category = db.prepare("SELECT id FROM categories WHERE id = ?").get(input.categoryId);
  if (!category) throw conflict("Categoria não encontrada.", "CATEGORY_NOT_FOUND");
  const now = nowIso();
  db.exec("BEGIN IMMEDIATE");
  try {
    const info = db
      .prepare(
        `INSERT INTO products
          (category_id, name, description, price_cents, promo_price_cents, image_url, includes, active, available, featured, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.categoryId,
        input.name,
        input.description,
        input.priceCents,
        input.promoPriceCents,
        input.imageUrl,
        input.includes,
        input.active ? 1 : 0,
        input.available ? 1 : 0,
        input.featured ? 1 : 0,
        input.sortOrder,
        now,
        now,
      );
    const productId = Number(info.lastInsertRowid);
    replaceOptionGroups(db, productId, input.optionGroups);
    db.exec("COMMIT");
    const created = getProduct(db, productId);
    if (!created) throw notFound("Produto não encontrado após criação.");
    return created;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function updateProduct(db: Db, id: number, input: ProductInput): ProductDto {
  const existing = db.prepare("SELECT id FROM products WHERE id = ?").get(id);
  if (!existing) notFound("Produto não encontrado.");
  const category = db.prepare("SELECT id FROM categories WHERE id = ?").get(input.categoryId);
  if (!category) throw conflict("Categoria não encontrada.", "CATEGORY_NOT_FOUND");
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(
      `UPDATE products SET
        category_id = ?, name = ?, description = ?, price_cents = ?, promo_price_cents = ?, image_url = ?,
        includes = ?, active = ?, available = ?, featured = ?, sort_order = ?, updated_at = ?
       WHERE id = ?`,
    ).run(
      input.categoryId,
      input.name,
      input.description,
      input.priceCents,
      input.promoPriceCents,
      input.imageUrl,
      input.includes,
      input.active ? 1 : 0,
      input.available ? 1 : 0,
      input.featured ? 1 : 0,
      input.sortOrder,
      nowIso(),
      id,
    );
    replaceOptionGroups(db, id, input.optionGroups);
    db.exec("COMMIT");
    const updated = getProduct(db, id);
    if (!updated) throw notFound("Produto não encontrado.");
    return updated;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function deleteProduct(db: Db, id: number): void {
  const existing = db.prepare("SELECT id FROM products WHERE id = ?").get(id);
  if (!existing) notFound("Produto não encontrado.");
  db.prepare("DELETE FROM products WHERE id = ?").run(id);
}

/* -------------------------------------------------------------------------- */
/* Zonas de entrega                                                            */
/* -------------------------------------------------------------------------- */

function mapZone(row: ZoneRow): ZoneDto {
  return {
    id: row.id,
    name: row.name,
    feeCents: row.fee_cents,
    etaMinMinutes: row.eta_min_minutes,
    etaMaxMinutes: row.eta_max_minutes,
    active: Boolean(row.active),
    sortOrder: row.sort_order,
  };
}

export function listZones(db: Db, includeInactive = false): ZoneDto[] {
  const where = includeInactive ? "" : "WHERE active = 1";
  const rows = db.prepare(`SELECT * FROM delivery_zones ${where} ORDER BY sort_order ASC, id ASC`).all() as unknown as ZoneRow[];
  return rows.map(mapZone);
}

export function createZone(db: Db, input: ZoneInput): ZoneDto {
  const info = db
    .prepare(
      "INSERT INTO delivery_zones (name, fee_cents, eta_min_minutes, eta_max_minutes, active, sort_order) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .run(input.name, input.feeCents, input.etaMinMinutes, input.etaMaxMinutes, input.active ? 1 : 0, input.sortOrder);
  const row = db.prepare("SELECT * FROM delivery_zones WHERE id = ?").get(Number(info.lastInsertRowid)) as unknown as ZoneRow;
  return mapZone(row);
}

export function updateZone(db: Db, id: number, input: ZoneInput): ZoneDto {
  const existing = db.prepare("SELECT id FROM delivery_zones WHERE id = ?").get(id);
  if (!existing) notFound("Bairro/região não encontrado.");
  db.prepare(
    "UPDATE delivery_zones SET name = ?, fee_cents = ?, eta_min_minutes = ?, eta_max_minutes = ?, active = ?, sort_order = ? WHERE id = ?",
  ).run(input.name, input.feeCents, input.etaMinMinutes, input.etaMaxMinutes, input.active ? 1 : 0, input.sortOrder, id);
  const row = db.prepare("SELECT * FROM delivery_zones WHERE id = ?").get(id) as unknown as ZoneRow;
  return mapZone(row);
}

export function deleteZone(db: Db, id: number): void {
  const existing = db.prepare("SELECT id FROM delivery_zones WHERE id = ?").get(id);
  if (!existing) notFound("Bairro/região não encontrado.");
  db.prepare("DELETE FROM delivery_zones WHERE id = ?").run(id);
}

/* -------------------------------------------------------------------------- */
/* Administradores e sessões                                                   */
/* -------------------------------------------------------------------------- */

type AdminRow = {
  id: number;
  name: string;
  email: string;
  password_hash: string;
};

export function mapAdmin(row: Pick<AdminRow, "id" | "name" | "email">): AdminUser {
  return { id: row.id, name: row.name, email: row.email };
}

export function findAdminByEmail(db: Db, email: string): (AdminUser & { passwordHash: string }) | null {
  const row = db.prepare("SELECT * FROM admin_users WHERE email = ? COLLATE NOCASE").get(email.trim().toLowerCase()) as unknown as AdminRow | undefined;
  if (!row) return null;
  return { ...mapAdmin(row), passwordHash: row.password_hash };
}

export function findAdminById(db: Db, id: number): AdminUser | null {
  const row = db.prepare("SELECT id, name, email FROM admin_users WHERE id = ?").get(id) as unknown as AdminRow | undefined;
  return row ? mapAdmin(row) : null;
}

export function updateAdminPassword(db: Db, id: number, passwordHash: string): void {
  db.prepare("UPDATE admin_users SET password_hash = ? WHERE id = ?").run(passwordHash, id);
}

export function createSession(db: Db, adminId: number, days: number): string {
  const token = generateToken(32);
  const now = new Date();
  const expires = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now.toISOString());
  db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)").run(
    sha256(token),
    adminId,
    expires.toISOString(),
    now.toISOString(),
  );
  return token;
}

export function getAdminBySessionToken(db: Db, token: string): AdminUser | null {
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT u.id, u.name, u.email
       FROM sessions s JOIN admin_users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .get(sha256(token), nowIso()) as unknown as AdminRow | undefined;
  return row ? mapAdmin(row) : null;
}

export function deleteSession(db: Db, token: string): void {
  if (!token) return;
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
}
