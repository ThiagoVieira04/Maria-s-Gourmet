import QRCode from "qrcode";
import type {
  AdminSummary,
  CardType,
  Fulfillment,
  OrderAddress,
  OrderDto,
  OrderItemDto,
  OrderItemOption,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PixPaymentInfo,
  StatusHistoryDto,
  StoreSettings,
} from "../shared/types";
import { generateToken, nowIso, type Db } from "./db";
import { badRequest, conflict, notFound } from "./errors";
import { buildPixPayload } from "./pix";
import { getSettings, listCategories, listProducts, listZones } from "./repository";
import { computeStoreState } from "./store-state";
import type { CreateOrderInput } from "./validation";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** O link público do pedido (token na URL) expira após este prazo; o painel continua com acesso ao histórico. */
const PUBLIC_ORDER_TOKEN_TTL_DAYS = 90;
const PUBLIC_ORDER_TOKEN_TTL_MS = PUBLIC_ORDER_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000;

type OrderRow = {
  id: number;
  code: string;
  public_token: string;
  customer_name: string;
  customer_phone: string;
  fulfillment: Fulfillment;
  address_json: string | null;
  zone_id: number | null;
  zone_name: string | null;
  delivery_fee_cents: number;
  subtotal_cents: number;
  total_cents: number;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  change_for_cents: number | null;
  card_type: CardType | null;
  notes: string;
  status: OrderStatus;
  pix_txid: string | null;
  pix_payload: string | null;
  created_at: string;
  updated_at: string;
  paid_at: string | null;
};

type OrderItemRow = {
  id: number;
  order_id: number;
  product_id: number | null;
  name: string;
  image_url: string | null;
  unit_price_cents: number;
  quantity: number;
  notes: string;
  options_json: string;
  line_total_cents: number;
};

type HistoryRow = {
  id: number;
  order_id: number;
  status: OrderStatus;
  note: string;
  created_at: string;
};

const STATUS_LABELS: Record<OrderStatus, string> = {
  awaiting_payment: "Aguardando pagamento",
  payment_review: "Pagamento em conferência",
  received: "Recebido",
  preparing: "Em preparo",
  out_for_delivery: "Saiu para entrega",
  ready_for_pickup: "Pronto para retirada",
  delivered: "Entregue",
  picked_up: "Retirado",
  cancelled: "Cancelado",
};

const ACTIVE_STATUSES: OrderStatus[] = ["received", "preparing", "out_for_delivery", "ready_for_pickup"];
const PIX_WAITING_STATUSES: OrderStatus[] = ["awaiting_payment", "payment_review"];

async function getRawOrderById(db: Db, id: number): Promise<OrderRow | null> {
  return db.get<OrderRow>("SELECT * FROM orders WHERE id = ?", [id]);
}

async function getRawOrderByToken(db: Db, token: string): Promise<OrderRow | null> {
  const cutoff = new Date(Date.now() - PUBLIC_ORDER_TOKEN_TTL_MS).toISOString();
  return db.get<OrderRow>("SELECT * FROM orders WHERE public_token = ? AND created_at >= ?", [token, cutoff]);
}

async function toOrderDto(db: Db, row: OrderRow, settings: StoreSettings): Promise<OrderDto> {
  const itemRows = await db.all<OrderItemRow>("SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC", [row.id]);
  const items: OrderItemDto[] = itemRows.map((item) => ({
    id: item.id,
    productId: item.product_id,
    name: item.name,
    imageUrl: item.image_url,
    unitPriceCents: item.unit_price_cents,
    quantity: item.quantity,
    notes: item.notes,
    options: JSON.parse(item.options_json) as OrderItemOption[],
    lineTotalCents: item.line_total_cents,
  }));

  const historyRows = await db.all<HistoryRow>(
    "SELECT * FROM order_status_history WHERE order_id = ? ORDER BY created_at ASC, id ASC",
    [row.id],
  );
  const history: StatusHistoryDto[] = historyRows.map((entry) => ({
    status: entry.status,
    note: entry.note,
    createdAt: entry.created_at,
  }));

  let pix: PixPaymentInfo | null = null;
  if (row.pix_payload && row.payment_method === "pix" && PIX_WAITING_STATUSES.includes(row.status)) {
    const qrCodeDataUrl = await QRCode.toDataURL(row.pix_payload, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 360,
      color: { dark: "#3b0910", light: "#ffffff" },
    });
    pix = {
      payload: row.pix_payload,
      qrCodeDataUrl,
      beneficiary: settings.payments.pix.beneficiary,
      amountCents: row.total_cents,
      txid: row.pix_txid ?? "",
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
    address: row.address_json ? (JSON.parse(row.address_json) as OrderAddress) : null,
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
    paidAt: row.paid_at,
  };
}

async function addHistory(
  db: Db,
  orderId: number,
  status: OrderStatus,
  note: string,
  createdAt = nowIso(),
): Promise<void> {
  await db.run("INSERT INTO order_status_history (order_id, status, note, created_at) VALUES (?, ?, ?, ?)", [
    orderId,
    status,
    note,
    createdAt,
  ]);
}

/* -------------------------------------------------------------------------- */
/* Criação de pedido (cliente)                                                 */
/* -------------------------------------------------------------------------- */

export async function createOrder(
  db: Db,
  settings: StoreSettings,
  input: CreateOrderInput,
): Promise<{ token: string; code: string; order: OrderDto }> {
  const now = new Date();
  const state = computeStoreState(settings, now);

  if (!state.isOpen) {
    throw conflict(state.message || "A loja está fechada no momento.", "STORE_CLOSED");
  }

  const isDelivery = input.fulfillment === "delivery";
  if (isDelivery && !settings.delivery.enabled) {
    throw badRequest("A entrega está desativada no momento. Escolha retirada ou tente novamente mais tarde.", "DELIVERY_DISABLED");
  }
  if (!isDelivery && !settings.delivery.pickupEnabled) {
    throw badRequest("A retirada está desativada no momento. Escolha entrega.", "PICKUP_DISABLED");
  }

  const method = input.paymentMethod;
  if (method === "pix" && !settings.payments.pixEnabled) throw badRequest("O pagamento via PIX está indisponível no momento.", "PAYMENT_DISABLED");
  if (method === "cash" && !settings.payments.cashEnabled) throw badRequest("O pagamento em dinheiro está indisponível no momento.", "PAYMENT_DISABLED");
  if (method === "card" && !settings.payments.cardEnabled) throw badRequest("O pagamento no cartão está indisponível no momento.", "PAYMENT_DISABLED");

  // Zona de entrega
  let zone: { id: number; name: string; feeCents: number } | null = null;
  if (isDelivery) {
    const zones = await listZones(db, false);
    const found = zones.find((z) => z.id === input.zoneId);
    if (!found) {
      throw badRequest("O bairro selecionado não está mais disponível para entrega. Escolha outra opção.", "ZONE_UNAVAILABLE");
    }
    zone = { id: found.id, name: found.name, feeCents: found.feeCents };
  }

  // Produtos, opções e preços — sempre recalculados no servidor.
  const categories = new Map((await listCategories(db, true)).map((category) => [category.id, category]));
  const products = new Map((await listProducts(db)).map((product) => [product.id, product]));
  const draftItems: OrderItemDto[] = [];
  let subtotalCents = 0;

  for (const item of input.items) {
    const product = products.get(item.productId);
    if (!product) {
      throw conflict("Um dos itens do pedido não existe mais. Atualize sua sacola.", "PRODUCT_NOT_FOUND");
    }
    const category = categories.get(product.categoryId);
    if (!product.active || !product.available || !category?.active) {
      throw conflict(`${product.name} não está disponível no momento. Remova o item ou tente novamente mais tarde.`, "PRODUCT_UNAVAILABLE");
    }

    const uniqueOptionIds = [...new Set(item.optionIds)];
    const optionLookup = new Map<number, { groupId: number; groupName: string; name: string; priceCents: number }>();
    for (const group of product.optionGroups) {
      for (const option of group.options) {
        if (option.active) {
          optionLookup.set(option.id, {
            groupId: group.id,
            groupName: group.name,
            name: option.name,
            priceCents: option.priceCents,
          });
        }
      }
    }

    const selected: OrderItemOption[] = [];
    for (const optionId of uniqueOptionIds) {
      const option = optionLookup.get(optionId);
      if (!option) {
        throw badRequest(`Uma opção escolhida para "${product.name}" não está mais disponível.`, "OPTION_UNAVAILABLE");
      }
      selected.push({ group: option.groupName, name: option.name, priceCents: option.priceCents });
    }

    // Itens inclusos (ex.: salada à parte grátis) entram no snapshot da comanda com valor zero.
    const includedItems: OrderItemOption[] = /salada/i.test(product.includes)
      ? [{ group: "Acompanha", name: "Salada à parte (incluída)", priceCents: 0 }]
      : [];

    for (const group of product.optionGroups) {
      const count = uniqueOptionIds.filter((optionId) => optionLookup.get(optionId)?.groupId === group.id).length;
      const activeOptionsCount = group.options.filter((option) => option.active).length;
      const effectiveMax = Math.min(group.maxSelected, activeOptionsCount);
      if (count < group.minSelected) {
        throw badRequest(`Escolha pelo menos ${group.minSelected} opção(ões) em "${group.name}" para ${product.name}.`, "OPTION_REQUIRED");
      }
      if (count > effectiveMax) {
        throw badRequest(`Escolha no máximo ${effectiveMax} opção(ões) em "${group.name}" para ${product.name}.`, "OPTION_LIMIT");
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
      lineTotalCents,
    });
    subtotalCents += lineTotalCents;
  }

  if (isDelivery && settings.delivery.minOrderCents > 0 && subtotalCents < settings.delivery.minOrderCents) {
    throw badRequest(
      `O pedido mínimo para entrega é ${brl.format(settings.delivery.minOrderCents / 100)}. Adicione mais itens à sacola.`,
      "MIN_ORDER",
    );
  }

  const deliveryFeeCents = zone?.feeCents ?? 0;
  const totalCents = subtotalCents + deliveryFeeCents;

  if (method === "pix" && totalCents <= 0) {
    throw badRequest("Não é possível gerar PIX para um pedido sem valor.", "INVALID_TOTAL");
  }
  if (method === "cash" && input.changeForCents !== null && input.changeForCents < totalCents) {
    throw badRequest("O valor informado para troco precisa ser maior ou igual ao total do pedido.", "INVALID_CHANGE");
  }

  const address = isDelivery ? input.address : null;
  const token = generateToken(24);
  const status: OrderStatus = method === "pix" ? "awaiting_payment" : "received";
  const timestamp = now.toISOString();

  const orderId = await db.tx(async (tx) => {
    const inserted = await tx.get<{ id: number }>(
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
        timestamp,
      ],
    );
    if (!inserted) throw new Error("Pedido não foi criado.");
    const id = inserted.id;
    const code = `MG-${String(id).padStart(4, "0")}`;
    let pixTxid: string | null = null;
    let pixPayload: string | null = null;
    if (method === "pix") {
      pixTxid = `MG${String(id).padStart(4, "0")}`;
      pixPayload = buildPixPayload({
        key: settings.payments.pix.key,
        beneficiary: settings.payments.pix.beneficiary,
        city: settings.payments.pix.city,
        amountCents: totalCents,
        txid: pixTxid,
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
          item.lineTotalCents,
        ],
      );
    }

    const initialNote =
      method === "pix"
        ? "Pedido criado — aguardando pagamento via PIX."
        : method === "cash"
          ? `Pedido recebido — pagamento em dinheiro ${isDelivery ? "na entrega" : "na retirada"}.`
          : `Pedido recebido — pagamento no cartão ${isDelivery ? "na entrega" : "na retirada"}.`;
    await addHistory(tx, id, status, initialNote, timestamp);
    return id;
  });

  const row = await getRawOrderById(db, orderId);
  if (!row) throw notFound("Pedido não encontrado após criação.");
  return { token, code: row.code, order: await toOrderDto(db, row, settings) };
}

/* -------------------------------------------------------------------------- */
/* Consultas                                                                   */
/* -------------------------------------------------------------------------- */

export async function getPublicOrder(db: Db, token: string): Promise<OrderDto> {
  const row = await getRawOrderByToken(db, token);
  if (!row) notFound("Pedido não encontrado. Confira o link ou fale com a loja.");
  return toOrderDto(db, row, await getSettings(db));
}

export async function getAdminOrder(db: Db, id: number): Promise<OrderDto> {
  const row = await getRawOrderById(db, id);
  if (!row) notFound("Pedido não encontrado.");
  return toOrderDto(db, row, await getSettings(db));
}

export type AdminOrderGroup = "all" | "pending_pix" | "awaiting_pix" | "active" | "done" | "cancelled";

export interface AdminOrderFilters {
  group?: AdminOrderGroup;
  q?: string;
}

export async function listAdminOrders(db: Db, filters: AdminOrderFilters = {}): Promise<OrderDto[]> {
  const where: string[] = [];
  const params: Array<string | number> = [];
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
  const rows = await db.all<OrderRow>(sql, params);
  const settings = await getSettings(db);
  return Promise.all(rows.map((row) => toOrderDto(db, row, settings)));
}

export async function getAdminSummary(db: Db): Promise<AdminSummary> {
  const now = new Date();
  const dateLabel = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    weekday: "long",
    day: "2-digit",
    month: "long",
  }).format(now);
  const localDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

  // São Paulo é UTC-3 o ano todo (sem horário de verão). Recorte do dia em UTC para usar os índices.
  const startIso = new Date(`${localDate}T00:00:00-03:00`).toISOString();
  const endIso = new Date(new Date(startIso).getTime() + 24 * 60 * 60 * 1000).toISOString();

  const ordersToday = await db.get<{ count: number | string }>(
    "SELECT COUNT(*) AS count FROM orders WHERE created_at >= ? AND created_at < ?",
    [startIso, endIso],
  );
  const paidRevenue = await db.get<{ total: number | string }>(
    "SELECT COALESCE(SUM(total_cents), 0) AS total FROM orders WHERE payment_status = 'paid' AND paid_at IS NOT NULL AND paid_at >= ? AND paid_at < ? AND status != 'cancelled'",
    [startIso, endIso],
  );
  const active = await db.get<{ count: number | string }>(
    "SELECT COUNT(*) AS count FROM orders WHERE status IN ('received','preparing','out_for_delivery','ready_for_pickup')",
  );
  const pendingPix = await db.get<{ count: number | string }>("SELECT COUNT(*) AS count FROM orders WHERE status = 'payment_review'");
  const awaitingPix = await db.get<{ count: number | string }>("SELECT COUNT(*) AS count FROM orders WHERE status = 'awaiting_payment'");
  const ticket = await db.get<{ average: number | string }>(
    "SELECT COALESCE(AVG(total_cents), 0) AS average FROM orders WHERE created_at >= ? AND created_at < ? AND status != 'cancelled'",
    [startIso, endIso],
  );
  const topProducts = await db.all<{ name: string; quantity: number | string }>(
    `SELECT oi.name AS name, SUM(oi.quantity) AS quantity
     FROM order_items oi JOIN orders o ON o.id = oi.order_id
     WHERE o.created_at >= ? AND o.created_at < ? AND o.status != 'cancelled'
     GROUP BY oi.name ORDER BY SUM(oi.quantity) DESC, oi.name ASC LIMIT 5`,
    [startIso, endIso],
  );

  const settings = await getSettings(db);
  const recentRows = await db.all<OrderRow>("SELECT * FROM orders ORDER BY created_at DESC, id DESC LIMIT 8");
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
    recentOrders,
  };
}

/* -------------------------------------------------------------------------- */
/* Ações do cliente                                                            */
/* -------------------------------------------------------------------------- */

/** Cliente informa que pagou o PIX. Não confirma o pagamento — apenas avisa a loja. */
export async function customerMarkPixPaid(db: Db, token: string): Promise<OrderDto> {
  const row = await getRawOrderByToken(db, token);
  if (!row) notFound("Pedido não encontrado.");
  if (row.payment_method !== "pix") {
    throw conflict("Este pedido não usa pagamento via PIX.", "NOT_PIX");
  }
  if (row.status === "payment_review") {
    return toOrderDto(db, row, await getSettings(db));
  }
  if (row.status === "cancelled") {
    throw conflict("Este pedido foi cancelado. Fale com a loja se já realizou o pagamento.", "ORDER_CANCELLED");
  }
  if (row.status === "awaiting_payment") {
    const timestamp = nowIso();
    await db.tx(async (tx) => {
      await tx.run("UPDATE orders SET status = 'payment_review', payment_status = 'review', updated_at = ? WHERE id = ?", [
        timestamp,
        row.id,
      ]);
      await addHistory(tx, row.id, "payment_review", "Cliente informou o pagamento via PIX — aguardando conferência da loja.", timestamp);
    });
    return getPublicOrder(db, token);
  }
  // Já confirmado/em andamento: devolve o estado atual sem erro.
  return toOrderDto(db, row, await getSettings(db));
}

/* -------------------------------------------------------------------------- */
/* Ações do administrador                                                      */
/* -------------------------------------------------------------------------- */

function allowedNextStatuses(row: OrderRow): OrderStatus[] {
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

function defaultStatusNote(status: OrderStatus): string {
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

export async function updateOrderStatus(db: Db, id: number, status: OrderStatus, note = ""): Promise<OrderDto> {
  const row = await getRawOrderById(db, id);
  if (!row) notFound("Pedido não encontrado.");
  const allowed = allowedNextStatuses(row);
  if (!allowed.includes(status)) {
    throw conflict(
      `Não é possível alterar o pedido de "${STATUS_LABELS[row.status]}" para "${STATUS_LABELS[status]}".`,
      "INVALID_TRANSITION",
    );
  }

  const timestamp = nowIso();
  const cleanNote = note.trim();
  const historyNote =
    status === "cancelled"
      ? cleanNote
        ? `Cancelado: ${cleanNote}`
        : defaultStatusNote(status)
      : cleanNote || defaultStatusNote(status);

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
      id,
    ]);
    await addHistory(tx, id, status, historyNote, timestamp);
  });

  return getAdminOrder(db, id);
}

export async function updateOrderPayment(db: Db, id: number, action: "confirm" | "reject"): Promise<OrderDto> {
  const row = await getRawOrderById(db, id);
  if (!row) notFound("Pedido não encontrado.");
  const timestamp = nowIso();

  if (action === "reject") {
    if (row.payment_method !== "pix") {
      throw conflict("Apenas pedidos com PIX podem ter o pagamento devolvido para conferência.", "NOT_PIX");
    }
    if (row.status !== "payment_review") {
      throw conflict("Só é possível devolver para \"Aguardando pagamento\" pedidos com PIX em conferência.", "INVALID_PAYMENT_STATE");
    }
    await db.tx(async (tx) => {
      await tx.run("UPDATE orders SET status = 'awaiting_payment', payment_status = 'pending', updated_at = ? WHERE id = ?", [
        timestamp,
        id,
      ]);
      await addHistory(tx, id, "awaiting_payment", "Pagamento PIX não localizado. Pedido voltou para aguardar pagamento.", timestamp);
    });
    return getAdminOrder(db, id);
  }

  // action === "confirm"
  if (row.payment_status === "paid") {
    return getAdminOrder(db, id);
  }
  if (row.status === "cancelled" || row.status === "delivered" || row.status === "picked_up") {
    throw conflict("Não é possível confirmar o pagamento de um pedido cancelado ou finalizado.", "INVALID_PAYMENT_STATE");
  }

  await db.tx(async (tx) => {
    if (row.payment_method === "pix") {
      if (!PIX_WAITING_STATUSES.includes(row.status)) {
        throw conflict("Este pedido não está aguardando conferência de PIX.", "INVALID_PAYMENT_STATE");
      }
      await tx.run("UPDATE orders SET status = 'received', payment_status = 'paid', paid_at = ?, updated_at = ? WHERE id = ?", [
        timestamp,
        timestamp,
        id,
      ]);
      await addHistory(tx, id, "received", "Pagamento PIX confirmado pela loja. Pedido recebido.", timestamp);
    } else {
      await tx.run("UPDATE orders SET payment_status = 'paid', paid_at = ?, updated_at = ? WHERE id = ?", [
        timestamp,
        timestamp,
        id,
      ]);
      await addHistory(
        tx,
        id,
        row.status,
        row.payment_method === "cash" ? "Pagamento em dinheiro confirmado pela loja." : "Pagamento no cartão confirmado pela loja.",
        timestamp,
      );
    }
  });

  return getAdminOrder(db, id);
}

export { ACTIVE_STATUSES, STATUS_LABELS };
