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
  active: boolean;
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
  active: boolean;
  available: boolean;
  featured: boolean;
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
  active: boolean;
  sort_order: number;
};

type ZoneRow = {
  id: number;
  name: string;
  fee_cents: number;
  eta_min_minutes: number;
  eta_max_minutes: number;
  active: boolean;
  sort_order: number;
};

/* -------------------------------------------------------------------------- */
/* Configurações da loja                                                       */
/* -------------------------------------------------------------------------- */

export async function getSettings(db: Db): Promise<StoreSettings> {
  const row = await db.get<{ data: string }>("SELECT data FROM settings WHERE id = 1");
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

export async function saveSettings(db: Db, settings: StoreSettings): Promise<StoreSettings> {
  await db.run(
    "INSERT INTO settings (id, data, updated_at) VALUES (1, ?, ?) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at",
    [JSON.stringify(settings), nowIso()],
  );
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

export async function listCategories(db: Db, includeInactive = false): Promise<CategoryDto[]> {
  const where = includeInactive ? "" : "WHERE active = TRUE";
  const rows = await db.all<CategoryRow>(`SELECT * FROM categories ${where} ORDER BY sort_order ASC, id ASC`);
  return rows.map(mapCategory);
}

async function uniqueCategorySlug(db: Db, base: string, excludeId?: number): Promise<string> {
  const root = slugify(base);
  let candidate = root;
  let suffix = 2;
  for (;;) {
    const row = await db.get<{ id: number }>("SELECT id FROM categories WHERE slug = ?", [candidate]);
    if (!row || row.id === excludeId) return candidate;
    candidate = `${root}-${suffix}`;
    suffix += 1;
  }
}

export async function createCategory(db: Db, input: CategoryInput): Promise<CategoryDto> {
  const now = nowIso();
  const slug = await uniqueCategorySlug(db, input.name);
  const row = await db.get<CategoryRow>(
    "INSERT INTO categories (name, slug, description, sort_order, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *",
    [input.name, slug, input.description, input.sortOrder, input.active, now, now],
  );
  if (!row) throw new Error("Categoria não foi criada.");
  return mapCategory(row);
}

export async function updateCategory(db: Db, id: number, input: CategoryInput): Promise<CategoryDto> {
  const existing = await db.get<CategoryRow>("SELECT * FROM categories WHERE id = ?", [id]);
  if (!existing) notFound("Categoria não encontrada.");
  const slug = await uniqueCategorySlug(db, input.name, id);
  const row = await db.get<CategoryRow>(
    "UPDATE categories SET name = ?, slug = ?, description = ?, sort_order = ?, active = ?, updated_at = ? WHERE id = ? RETURNING *",
    [input.name, slug, input.description, input.sortOrder, input.active, nowIso(), id],
  );
  if (!row) notFound("Categoria não encontrada.");
  return mapCategory(row);
}

export async function deleteCategory(db: Db, id: number): Promise<void> {
  const existing = await db.get<{ id: number }>("SELECT id FROM categories WHERE id = ?", [id]);
  if (!existing) notFound("Categoria não encontrada.");
  const products = await db.get<{ count: number | string }>("SELECT COUNT(*) AS count FROM products WHERE category_id = ?", [id]);
  if (Number(products?.count ?? 0) > 0) {
    conflict("Esta categoria possui produtos. Mova ou exclua os produtos antes de removê-la.", "CATEGORY_HAS_PRODUCTS");
  }
  await db.run("DELETE FROM categories WHERE id = ?", [id]);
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

async function getOptionGroups(db: Db, productId: number, publicOnly: boolean): Promise<OptionGroupDto[]> {
  const groups = await db.all<GroupRow>(
    "SELECT * FROM option_groups WHERE product_id = ? ORDER BY sort_order ASC, id ASC",
    [productId],
  );
  return Promise.all(
    groups.map(async (group) => {
      const options = publicOnly
        ? await db.all<OptionRow>(
            "SELECT * FROM options WHERE group_id = ? AND active = TRUE ORDER BY sort_order ASC, id ASC",
            [group.id],
          )
        : await db.all<OptionRow>("SELECT * FROM options WHERE group_id = ? ORDER BY sort_order ASC, id ASC", [group.id]);
      return {
        id: group.id,
        name: group.name,
        minSelected: group.min_selected,
        maxSelected: group.max_selected,
        sortOrder: group.sort_order,
        options: options.map(mapOption),
      };
    }),
  );
}

async function mapProduct(db: Db, row: ProductRow, publicOnly: boolean): Promise<ProductDto> {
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
    updatedAt: row.updated_at,
  };
}

/**
 * Lista produtos. No modo público, retorna apenas produtos exibidos (`active`)
 * de categorias ativas — incluindo os marcados como indisponíveis/esgotados.
 */
export async function listProducts(db: Db, options: { publicOnly?: boolean } = {}): Promise<ProductDto[]> {
  const publicOnly = options.publicOnly ?? false;
  const rows = publicOnly
    ? await db.all<ProductRow>(
        `SELECT p.* FROM products p
         JOIN categories c ON c.id = p.category_id
         WHERE p.active = TRUE AND c.active = TRUE
         ORDER BY c.sort_order ASC, c.id ASC, p.sort_order ASC, p.id ASC`,
      )
    : await db.all<ProductRow>(
        `SELECT p.* FROM products p
         JOIN categories c ON c.id = p.category_id
         ORDER BY c.sort_order ASC, c.id ASC, p.sort_order ASC, p.id ASC`,
      );
  return Promise.all(rows.map((row) => mapProduct(db, row, publicOnly)));
}

async function getProduct(db: Db, id: number): Promise<ProductDto | null> {
  const row = await db.get<ProductRow>("SELECT * FROM products WHERE id = ?", [id]);
  return row ? mapProduct(db, row, false) : null;
}

async function replaceOptionGroups(db: Db, productId: number, groups: ProductInput["optionGroups"]): Promise<void> {
  await db.run("DELETE FROM option_groups WHERE product_id = ?", [productId]);
  for (let groupIndex = 0; groupIndex < groups.length; groupIndex += 1) {
    const group = groups[groupIndex];
    const insertedGroup = await db.get<{ id: number }>(
      "INSERT INTO option_groups (product_id, name, min_selected, max_selected, sort_order) VALUES (?, ?, ?, ?, ?) RETURNING id",
      [productId, group.name, group.minSelected, group.maxSelected, group.sortOrder ?? groupIndex],
    );
    if (!insertedGroup) throw new Error("Grupo de opções não foi criado.");
    for (let optionIndex = 0; optionIndex < group.options.length; optionIndex += 1) {
      const option = group.options[optionIndex];
      await db.run(
        "INSERT INTO options (group_id, name, price_cents, active, sort_order) VALUES (?, ?, ?, ?, ?)",
        [insertedGroup.id, option.name, option.priceCents, option.active, option.sortOrder ?? optionIndex],
      );
    }
  }
}

export async function createProduct(db: Db, input: ProductInput): Promise<ProductDto> {
  const category = await db.get<{ id: number }>("SELECT id FROM categories WHERE id = ?", [input.categoryId]);
  if (!category) throw conflict("Categoria não encontrada.", "CATEGORY_NOT_FOUND");
  const now = nowIso();
  return db.tx(async (tx) => {
    const inserted = await tx.get<{ id: number }>(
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
        now,
      ],
    );
    if (!inserted) throw new Error("Produto não foi criado.");
    await replaceOptionGroups(tx, inserted.id, input.optionGroups);
    const created = await getProduct(tx, inserted.id);
    if (!created) throw notFound("Produto não encontrado após criação.");
    return created;
  });
}

export async function updateProduct(db: Db, id: number, input: ProductInput): Promise<ProductDto> {
  const existing = await db.get<{ id: number }>("SELECT id FROM products WHERE id = ?", [id]);
  if (!existing) notFound("Produto não encontrado.");
  const category = await db.get<{ id: number }>("SELECT id FROM categories WHERE id = ?", [input.categoryId]);
  if (!category) throw conflict("Categoria não encontrada.", "CATEGORY_NOT_FOUND");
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
        id,
      ],
    );
    await replaceOptionGroups(tx, id, input.optionGroups);
    const updated = await getProduct(tx, id);
    if (!updated) throw notFound("Produto não encontrado.");
    return updated;
  });
}

export async function deleteProduct(db: Db, id: number): Promise<void> {
  const existing = await db.get<{ id: number }>("SELECT id FROM products WHERE id = ?", [id]);
  if (!existing) notFound("Produto não encontrado.");
  await db.run("DELETE FROM products WHERE id = ?", [id]);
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

export async function listZones(db: Db, includeInactive = false): Promise<ZoneDto[]> {
  const where = includeInactive ? "" : "WHERE active = TRUE";
  const rows = await db.all<ZoneRow>(`SELECT * FROM delivery_zones ${where} ORDER BY sort_order ASC, id ASC`);
  return rows.map(mapZone);
}

export async function createZone(db: Db, input: ZoneInput): Promise<ZoneDto> {
  const row = await db.get<ZoneRow>(
    "INSERT INTO delivery_zones (name, fee_cents, eta_min_minutes, eta_max_minutes, active, sort_order) VALUES (?, ?, ?, ?, ?, ?) RETURNING *",
    [input.name, input.feeCents, input.etaMinMinutes, input.etaMaxMinutes, input.active, input.sortOrder],
  );
  if (!row) throw new Error("Bairro/região não foi criado.");
  return mapZone(row);
}

export async function updateZone(db: Db, id: number, input: ZoneInput): Promise<ZoneDto> {
  const existing = await db.get<{ id: number }>("SELECT id FROM delivery_zones WHERE id = ?", [id]);
  if (!existing) notFound("Bairro/região não encontrado.");
  const row = await db.get<ZoneRow>(
    "UPDATE delivery_zones SET name = ?, fee_cents = ?, eta_min_minutes = ?, eta_max_minutes = ?, active = ?, sort_order = ? WHERE id = ? RETURNING *",
    [input.name, input.feeCents, input.etaMinMinutes, input.etaMaxMinutes, input.active, input.sortOrder, id],
  );
  if (!row) notFound("Bairro/região não encontrado.");
  return mapZone(row);
}

export async function deleteZone(db: Db, id: number): Promise<void> {
  const existing = await db.get<{ id: number }>("SELECT id FROM delivery_zones WHERE id = ?", [id]);
  if (!existing) notFound("Bairro/região não encontrado.");
  await db.run("DELETE FROM delivery_zones WHERE id = ?", [id]);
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

/** O campo `email` guarda o identificador de login do admin (usuário ou e-mail). */
export async function findAdminByLogin(db: Db, login: string): Promise<(AdminUser & { passwordHash: string }) | null> {
  const row = await db.get<AdminRow>("SELECT * FROM admin_users WHERE lower(email) = lower(?) LIMIT 1", [login.trim()]);
  if (!row) return null;
  return { ...mapAdmin(row), passwordHash: row.password_hash };
}

export async function updateAdminLogin(db: Db, id: number, login: string): Promise<void> {
  await db.run("UPDATE admin_users SET email = ? WHERE id = ?", [login.trim().toLowerCase(), id]);
}

export async function findAdminById(db: Db, id: number): Promise<AdminUser | null> {
  const row = await db.get<AdminRow>("SELECT id, name, email FROM admin_users WHERE id = ?", [id]);
  return row ? mapAdmin(row) : null;
}

export async function updateAdminPassword(db: Db, id: number, passwordHash: string): Promise<void> {
  await db.run("UPDATE admin_users SET password_hash = ? WHERE id = ?", [passwordHash, id]);
}

export async function createSession(db: Db, adminId: number, days: number): Promise<string> {
  const token = generateToken(32);
  const now = new Date();
  const expires = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  await db.run("DELETE FROM sessions WHERE expires_at <= ?", [now.toISOString()]);
  await db.run("INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)", [
    sha256(token),
    adminId,
    expires.toISOString(),
    now.toISOString(),
  ]);
  return token;
}

export async function getAdminBySessionToken(db: Db, token: string): Promise<AdminUser | null> {
  if (!token) return null;
  const row = await db.get<AdminRow>(
    `SELECT u.id, u.name, u.email
     FROM sessions s JOIN admin_users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
    [sha256(token), nowIso()],
  );
  return row ? mapAdmin(row) : null;
}

export async function deleteSession(db: Db, token: string): Promise<void> {
  if (!token) return;
  await db.run("DELETE FROM sessions WHERE token_hash = ?", [sha256(token)]);
}

export async function deleteAdminSessions(db: Db, adminId: number): Promise<void> {
  await db.run("DELETE FROM sessions WHERE user_id = ?", [adminId]);
}
