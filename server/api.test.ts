import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { newDb } from "pg-mem";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type {
  AdminBootstrapResponse,
  AdminSummary,
  OrderDto,
  ProductDto,
  PublicStoreResponse,
  StoreSettings,
} from "../shared/types";
import { createApp, PRODUCTION_CSP } from "./app";
import { createDbFromPool, migrate, seedDatabase, type Db, type PgPoolLike } from "./db";

const ADMIN = { identifier: "teste", password: "SenhaForte123" };

let db: Db;
let server: Server;
let baseUrl: string;
let adminCookie = "";
let store: PublicStoreResponse;

type ApiResult<T> = { status: number; body: T; headers: Headers };

async function api<T = unknown>(pathname: string, init: RequestInit = {}): Promise<ApiResult<T>> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(`${baseUrl}${pathname}`, { ...init, headers });
  const text = await response.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { status: response.status, body: body as T, headers: response.headers };
}

function adminHeaders(): Record<string, string> {
  return { Cookie: adminCookie };
}

async function setManualStatus(status: StoreSettings["manualStatus"]): Promise<void> {
  const bootstrap = await api<AdminBootstrapResponse>("/api/admin/bootstrap", { headers: adminHeaders() });
  bootstrap.body.settings.manualStatus = status;
  const response = await api("/api/admin/settings", {
    method: "PUT",
    headers: adminHeaders(),
    body: JSON.stringify(bootstrap.body.settings),
  });
  expect(response.status).toBe(200);
}

function quentinha(): ProductDto {
  const product = store.products.find((item) => item.name === "Quentinha de Carne Assada");
  if (!product) throw new Error("Quentinha de exemplo não encontrada no seed.");
  return product;
}

const address = {
  cep: "25931-000",
  street: "Rua Tânia",
  number: "130",
  complement: "",
  neighborhoodName: "Piabetá",
  city: "Magé",
  state: "RJ",
  reference: "",
};

function deliveryOrder(overrides: Record<string, unknown> = {}) {
  return {
    customer: { name: "Cliente Teste", phone: "(21) 99999-0000" },
    fulfillment: "delivery",
    zoneId: store.zones[0].id,
    address,
    paymentMethod: "pix",
    changeForCents: null,
    cardType: null,
    notes: "",
    items: [{ productId: quentinha().id, quantity: 2, notes: "Sem cebola", optionIds: [] }],
    ...overrides,
  };
}

beforeAll(async () => {
  const memory = newDb();
  const adapter = memory.adapters.createPg();
  const pool = new adapter.Pool();
  db = createDbFromPool(pool as unknown as PgPoolLike);
  await migrate(db, { enableRls: false });
  await seedDatabase(db, { adminName: "Teste", adminLogin: ADMIN.identifier, adminPassword: ADMIN.password });
  const app = createApp({ db, serveFrontend: false, rateLimit: false });
  server = await new Promise<Server>((resolve) => {
    const listening = app.listen(0, () => resolve(listening));
  });
  const { port } = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${port}`;

  const login = await api("/api/auth/login", { method: "POST", body: JSON.stringify(ADMIN) });
  expect(login.status).toBe(200);
  const cookie = login.headers.get("set-cookie");
  adminCookie = cookie?.split(";")[0] ?? "";

  const storeResponse = await api<PublicStoreResponse>("/api/store");
  expect(storeResponse.status).toBe(200);
  store = storeResponse.body;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await db.close();
});

describe("catálogo público", () => {
  it("expõe o cardápio de exemplo sem vazar a chave PIX", () => {
    expect(store.settings.store.name).toBe("Maria's Gourmet");
    expect(store.categories.map((category) => category.name)).toEqual(["Quentinhas"]);
    expect(store.products).toHaveLength(5);
    const quentinhas = store.products.filter((product) => product.name.startsWith("Quentinha"));
    expect(quentinhas.length).toBe(5);
    for (const item of quentinhas) {
      expect(item.priceCents).toBe(1200);
      expect(item.includes).toBe("Acompanha salada à parte, grátis");
      expect(item.optionGroups).toEqual([]);
    }
    expect(JSON.stringify(store)).not.toContain("01577749707");
    expect(JSON.stringify(store)).not.toContain("Shirley");
  });

  it("mantém o preço das quentinhas em R$ 12,00 mesmo quando o preço é enviado pelo cliente", async () => {
    await setManualStatus("open");
    const payload = deliveryOrder({ items: [{ productId: quentinha().id, quantity: 2, notes: "", optionIds: [], priceCents: 1 }] });
    const created = await api<{ token: string; code: string }>("/api/orders", { method: "POST", body: JSON.stringify(payload) });
    expect(created.status).toBe(201);
    const order = await api<OrderDto>(`/api/orders/${created.body.token}`);
    expect(order.body.subtotalCents).toBe(2400);
    expect(order.body.items[0].unitPriceCents).toBe(1200);
    expect(order.body.totalCents).toBe(2400 + store.zones[0].feeCents);
  });
});

describe("autenticação do painel", () => {
  it("protege as rotas administrativas", async () => {
    const unauthorized = await api("/api/admin/bootstrap");
    expect(unauthorized.status).toBe(401);
    const wrong = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifier: ADMIN.identifier, password: "errada" }),
    });
    expect(wrong.status).toBe(401);
    const me = await api<{ admin: { email: string } }>("/api/auth/me", { headers: adminHeaders() });
    expect(me.status).toBe(200);
    expect(me.body.admin.email).toBe(ADMIN.identifier);
  });

  it("permite alterar o usuário e a senha do administrador", async () => {
    const wrongPassword = await api("/api/auth/change-username", {
      method: "POST",
      headers: adminHeaders(),
      body: JSON.stringify({ currentPassword: "errada", newUsername: "marias" }),
    });
    expect(wrongPassword.status).toBe(400);

    const changedUsername = await api<{ ok: boolean; admin: { email: string } }>("/api/auth/change-username", {
      method: "POST",
      headers: adminHeaders(),
      body: JSON.stringify({ currentPassword: ADMIN.password, newUsername: "marias" }),
    });
    expect(changedUsername.status).toBe(200);
    expect(changedUsername.body.admin.email).toBe("marias");
    adminCookie = changedUsername.headers.get("set-cookie")?.split(";")[0] ?? adminCookie;

    const oldLogin = await api("/api/auth/login", { method: "POST", body: JSON.stringify(ADMIN) });
    expect(oldLogin.status).toBe(401);
    const loginWithUsername = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifier: "marias", password: ADMIN.password }),
    });
    expect(loginWithUsername.status).toBe(200);

    const newPassword = "mariasadmin";
    const changedPassword = await api("/api/auth/change-password", {
      method: "POST",
      headers: adminHeaders(),
      body: JSON.stringify({ currentPassword: ADMIN.password, newPassword }),
    });
    expect(changedPassword.status).toBe(200);
    adminCookie = changedPassword.headers.get("set-cookie")?.split(";")[0] ?? adminCookie;

    const oldPassword = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifier: "marias", password: ADMIN.password }),
    });
    expect(oldPassword.status).toBe(401);
    const finalLogin = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifier: "marias", password: newPassword }),
    });
    expect(finalLogin.status).toBe(200);
  });

  it("retorna as configurações completas para o administrador", async () => {
    const bootstrap = await api<AdminBootstrapResponse>("/api/admin/bootstrap", { headers: adminHeaders() });
    expect(bootstrap.status).toBe(200);
    expect(bootstrap.body.settings.payments.pix.key).toBe("01577749707");
    expect(bootstrap.body.settings.payments.pix.beneficiary).toContain("Shirley");
    expect(bootstrap.body.products.length).toBe(5);
  });
});

describe("cabeçalhos de segurança", () => {
  it("permite que o checkout consulte o ViaCEP em produção", async () => {
    const response = await api("/api/health");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(PRODUCTION_CSP).toContain("connect-src 'self' https://viacep.com.br");
    expect(PRODUCTION_CSP).toContain("script-src 'self' https://vlibras.gov.br");
    expect(PRODUCTION_CSP).toContain("frame-ancestors 'none'");
  });

  it("não permite cache compartilhado em respostas de autenticação e pedidos", async () => {
    const me = await api("/api/auth/me");
    expect(me.status).toBe(401);
    expect(me.headers.get("cache-control")).toBe("no-store");
    const order = await api("/api/orders/token-inexistente");
    expect(order.status).toBe(404);
    expect(order.headers.get("cache-control")).toBe("no-store");
  });
});

describe("upload de imagens", () => {
  it("rejeita arquivo cujo conteúdo não corresponde ao tipo declarado", async () => {
    const form = new FormData();
    form.append("file", new Blob(["isto não é uma imagem"], { type: "image/png" }), "falso.png");
    const response = await api("/api/admin/uploads", { method: "POST", headers: adminHeaders(), body: form });
    expect(response.status).toBe(400);
    expect((response.body as { code: string }).code).toBe("INVALID_FILE_TYPE");
  });

  it("aceita PNG válido e serve com tipo correto e cache imutável", async () => {
    const pngBytes = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const form = new FormData();
    form.append("file", new Blob([pngBytes], { type: "image/png" }), "ok.png");
    const response = await api<{ url?: string }>("/api/admin/uploads", { method: "POST", headers: adminHeaders(), body: form });
    expect(response.status).toBe(201);
    expect(response.body.url).toMatch(/^\/uploads\/.+\.png$/);

    const served = await fetch(`${baseUrl}${response.body.url}`);
    expect(served.status).toBe(200);
    expect(served.headers.get("content-type")).toBe("image/png");
    expect(served.headers.get("x-content-type-options")).toBe("nosniff");
    expect(served.headers.get("cache-control")).toContain("immutable");
  });
});

describe("pedido com PIX manual", () => {
  let token = "";
  let orderId = 0;

  it("cria o pedido aguardando pagamento e gera o BR Code correto", async () => {
    const created = await api<{ token: string; code: string }>("/api/orders", {
      method: "POST",
      body: JSON.stringify(deliveryOrder({ notes: "Entregar na portaria" })),
    });
    expect(created.status).toBe(201);
    token = created.body.token;
    expect(created.body.code).toMatch(/^MG-\d{4,}$/);

    const order = await api<OrderDto>(`/api/orders/${token}`);
    expect(order.status).toBe(200);
    const body = order.body;
    orderId = body.id ?? 0;
    expect(body.status).toBe("awaiting_payment");
    expect(body.paymentStatus).toBe("pending");
    expect(body.subtotalCents).toBe(2400);
    expect(body.deliveryFeeCents).toBe(store.zones[0].feeCents);
    expect(body.totalCents).toBe(2400 + store.zones[0].feeCents);
    expect(body.pix).not.toBeNull();
    expect(body.pix?.payload).toContain("br.gov.bcb.pix");
    expect(body.pix?.payload).toContain("01577749707");
    expect(body.pix?.payload).toContain("540529.00");
    expect(body.pix?.qrCodeDataUrl.startsWith("data:image/png;base64,")).toBe(true);
    expect(body.pix?.beneficiary).toBe("Shirley Souza de Aguiar Cordeiro");
    expect(body.items[0].notes).toBe("Sem cebola");
    expect(body.items[0].options).toEqual([{ group: "Acompanha", name: "Salada à parte (incluída)", priceCents: 0 }]);
    expect(body.notes).toBe("Entregar na portaria");
  });

  it("só entra em conferência quando o cliente avisa que pagou", async () => {
    const before = await api<{ orders: OrderDto[] }>("/api/admin/orders?group=pending_pix", { headers: adminHeaders() });
    expect(before.body.orders.some((order) => order.id === orderId)).toBe(false);

    const marked = await api<OrderDto>(`/api/orders/${token}/pix-paid`, { method: "POST" });
    expect(marked.status).toBe(200);
    expect(marked.body.status).toBe("payment_review");
    expect(marked.body.paymentStatus).toBe("review");
    expect(marked.body.paidAt).toBeNull();

    const after = await api<{ orders: OrderDto[] }>("/api/admin/orders?group=pending_pix", { headers: adminHeaders() });
    expect(after.body.orders.some((order) => order.id === orderId)).toBe(true);
  });

  it("não deixa o administrador iniciar o preparo sem confirmar o pagamento", async () => {
    const invalid = await api<{ code: string }>(`/api/admin/orders/${orderId}/status`, {
      method: "PATCH",
      headers: adminHeaders(),
      body: JSON.stringify({ status: "received", note: "" }),
    });
    expect(invalid.status).toBe(409);
    expect(invalid.body.code).toBe("INVALID_TRANSITION");
  });

  it("confirma o pagamento e segue o fluxo até entregue", async () => {
    const paid = await api<OrderDto>(`/api/admin/orders/${orderId}/payment`, {
      method: "POST",
      headers: adminHeaders(),
      body: JSON.stringify({ action: "confirm" }),
    });
    expect(paid.status).toBe(200);
    expect(paid.body.status).toBe("received");
    expect(paid.body.paymentStatus).toBe("paid");
    expect(paid.body.paidAt).not.toBeNull();
    expect(paid.body.pix).toBeNull();

    const sequence: Array<OrderDto["status"]> = ["preparing", "out_for_delivery", "delivered"];
    for (const status of sequence) {
      const updated = await api<OrderDto>(`/api/admin/orders/${orderId}/status`, {
        method: "PATCH",
        headers: adminHeaders(),
        body: JSON.stringify({ status, note: "" }),
      });
      expect(updated.status).toBe(200);
      expect(updated.body.status).toBe(status);
    }

    const finalOrder = await api<OrderDto>(`/api/orders/${token}`);
    expect(finalOrder.body.status).toBe("delivered");
    expect(finalOrder.body.history.map((entry) => entry.status)).toEqual([
      "awaiting_payment",
      "payment_review",
      "received",
      "preparing",
      "out_for_delivery",
      "delivered",
    ]);
  });

  it("rejeita transições inválidas", async () => {
    const invalid = await api(`/api/admin/orders/${orderId}/status`, {
      method: "PATCH",
      headers: adminHeaders(),
      body: JSON.stringify({ status: "preparing", note: "" }),
    });
    expect(invalid.status).toBe(409);
  });

  it("permite devolver um PIX em conferência para aguardando pagamento", async () => {
    const created = await api<{ token: string }>("/api/orders", { method: "POST", body: JSON.stringify(deliveryOrder()) });
    expect(created.status).toBe(201);
    const order = await api<OrderDto>(`/api/orders/${created.body.token}`);
    const id = order.body.id ?? 0;

    const marked = await api(`/api/orders/${created.body.token}/pix-paid`, { method: "POST" });
    expect(marked.status).toBe(200);
    const rejected = await api<OrderDto>(`/api/admin/orders/${id}/payment`, {
      method: "POST",
      headers: adminHeaders(),
      body: JSON.stringify({ action: "reject" }),
    });
    expect(rejected.status).toBe(200);
    expect(rejected.body.status).toBe("awaiting_payment");
    expect(rejected.body.paymentStatus).toBe("pending");
    expect(rejected.body.pix).not.toBeNull();
  });
});

describe("pedido em dinheiro na retirada", () => {
  it("valida troco, exige endereço na entrega e não cobra taxa na retirada", async () => {
    const missingAddress = await api("/api/orders", {
      method: "POST",
      body: JSON.stringify(deliveryOrder({ address: null })),
    });
    expect(missingAddress.status).toBe(422);

    const invalidChange = await api<{ code: string }>("/api/orders", {
      method: "POST",
      body: JSON.stringify(
        deliveryOrder({
          fulfillment: "pickup",
          zoneId: null,
          address: null,
          paymentMethod: "cash",
          changeForCents: 1000,
          items: [{ productId: quentinha().id, quantity: 1, notes: "", optionIds: [] }],
        }),
      ),
    });
    expect(invalidChange.status).toBe(400);
    expect(invalidChange.body.code).toBe("INVALID_CHANGE");

    const created = await api<{ token: string }>("/api/orders", {
      method: "POST",
      body: JSON.stringify(
        deliveryOrder({
          fulfillment: "pickup",
          zoneId: null,
          address: null,
          paymentMethod: "cash",
          changeForCents: 2000,
          items: [{ productId: quentinha().id, quantity: 1, notes: "Sem salada", optionIds: [] }],
        }),
      ),
    });
    expect(created.status).toBe(201);

    const order = await api<OrderDto>(`/api/orders/${created.body.token}`);
    expect(order.body.status).toBe("received");
    expect(order.body.paymentStatus).toBe("pending");
    expect(order.body.deliveryFeeCents).toBe(0);
    expect(order.body.totalCents).toBe(1200);
    expect(order.body.changeForCents).toBe(2000);
    expect(order.body.pix).toBeNull();

    const id = order.body.id ?? 0;
    for (const status of ["preparing", "ready_for_pickup", "picked_up"] as const) {
      const updated = await api<OrderDto>(`/api/admin/orders/${id}/status`, {
        method: "PATCH",
        headers: adminHeaders(),
        body: JSON.stringify({ status, note: "" }),
      });
      expect(updated.status).toBe(200);
    }
    const finished = await api<OrderDto>(`/api/admin/orders/${id}`, { headers: adminHeaders() });
    expect(finished.body.status).toBe("picked_up");
    expect(finished.body.paymentStatus).toBe("paid");
  });
});

describe("loja fechada, pedido mínimo e opções", () => {
  it("bloqueia novos pedidos quando a loja está fechada", async () => {
    await setManualStatus("closed");
    const blocked = await api<{ code: string }>("/api/orders", { method: "POST", body: JSON.stringify(deliveryOrder()) });
    expect(blocked.status).toBe(409);
    expect(blocked.body.code).toBe("STORE_CLOSED");
    await setManualStatus("open");
  });

  it("respeita o pedido mínimo configurado para entrega", async () => {
    const bootstrap = await api<AdminBootstrapResponse>("/api/admin/bootstrap", { headers: adminHeaders() });
    const original = bootstrap.body.settings.delivery.minOrderCents;
    bootstrap.body.settings.delivery.minOrderCents = 2000;
    await api("/api/admin/settings", { method: "PUT", headers: adminHeaders(), body: JSON.stringify(bootstrap.body.settings) });

    const blocked = await api<{ code: string }>("/api/orders", {
      method: "POST",
      body: JSON.stringify(deliveryOrder({ items: [{ productId: quentinha().id, quantity: 1, notes: "", optionIds: [] }] })),
    });
    expect(blocked.status).toBe(400);
    expect(blocked.body.code).toBe("MIN_ORDER");

    bootstrap.body.settings.delivery.minOrderCents = original;
    await api("/api/admin/settings", { method: "PUT", headers: adminHeaders(), body: JSON.stringify(bootstrap.body.settings) });
  });

  it("cadastra produto com adicionais, calcula o preço no servidor e preserva o histórico", async () => {
    const categories = await api<AdminBootstrapResponse>("/api/admin/bootstrap", { headers: adminHeaders() });
    const quentinhasCategory = categories.body.categories.find((category) => category.slug === "quentinhas");
    expect(quentinhasCategory).toBeTruthy();

    const createdProduct = await api<ProductDto>("/api/admin/products", {
      method: "POST",
      headers: adminHeaders(),
      body: JSON.stringify({
        categoryId: quentinhasCategory?.id,
        name: "Quentinha Especial",
        description: "Quentinha com adicionais opcionais.",
        priceCents: 1200,
        promoPriceCents: null,
        imageUrl: "/images/quentinha-carne-assada.jpg",
        includes: "Acompanha salada à parte, grátis",
        active: true,
        available: true,
        featured: false,
        sortOrder: 10,
        optionGroups: [
          {
            name: "Adicionais",
            minSelected: 0,
            maxSelected: 2,
            sortOrder: 1,
            options: [
              { name: "Ovo", priceCents: 200, active: true, sortOrder: 1 },
              { name: "Bacon", priceCents: 300, active: true, sortOrder: 2 },
            ],
          },
        ],
      }),
    });
    expect(createdProduct.status).toBe(201);
    const product = createdProduct.body;
    const egg = product.optionGroups[0].options.find((option) => option.name === "Ovo");
    expect(egg).toBeTruthy();

    const invalidOption = await api<{ code: string }>("/api/orders", {
      method: "POST",
      body: JSON.stringify(
        deliveryOrder({
          fulfillment: "pickup",
          zoneId: null,
          address: null,
          paymentMethod: "card",
          cardType: "debit",
          items: [{ productId: product.id, quantity: 1, notes: "", optionIds: [999999] }],
        }),
      ),
    });
    expect(invalidOption.status).toBe(400);
    expect(invalidOption.body.code).toBe("OPTION_UNAVAILABLE");

    const order = await api<{ token: string }>("/api/orders", {
      method: "POST",
      body: JSON.stringify(
        deliveryOrder({
          fulfillment: "pickup",
          zoneId: null,
          address: null,
          paymentMethod: "card",
          cardType: "debit",
          items: [{ productId: product.id, quantity: 2, notes: "", optionIds: [egg?.id] }],
        }),
      ),
    });
    expect(order.status).toBe(201);
    const placed = await api<OrderDto>(`/api/orders/${order.body.token}`);
    expect(placed.body.subtotalCents).toBe(2800);
    expect(placed.body.items[0].unitPriceCents).toBe(1400);
    expect(placed.body.items[0].options).toEqual([
      { group: "Acompanha", name: "Salada à parte (incluída)", priceCents: 0 },
      { group: "Adicionais", name: "Ovo", priceCents: 200 },
    ]);
    expect(placed.body.cardType).toBe("debit");

    const removed = await api(`/api/admin/products/${product.id}`, { method: "DELETE", headers: adminHeaders() });
    expect(removed.status).toBe(200);
    const history = await api<OrderDto>(`/api/orders/${order.body.token}`);
    expect(history.body.items[0].name).toBe("Quentinha Especial");
    expect(history.body.items[0].unitPriceCents).toBe(1400);
  });

  it("gerencia categorias e bairros e impede excluir categoria com produtos", async () => {
    const category = await api<{ id: number; name: string; slug: string }>("/api/admin/categories", {
      method: "POST",
      headers: adminHeaders(),
      body: JSON.stringify({ name: "Bebidas Especiais", description: "Teste", sortOrder: 9, active: true }),
    });
    expect(category.status).toBe(201);
    expect(category.body.slug).toBe("bebidas-especiais");
    const removedCategory = await api(`/api/admin/categories/${category.body.id}`, { method: "DELETE", headers: adminHeaders() });
    expect(removedCategory.status).toBe(200);

    const quentinhasCategory = store.categories.find((item) => item.slug === "quentinhas");
    const blockedDelete = await api(`/api/admin/categories/${quentinhasCategory?.id}`, { method: "DELETE", headers: adminHeaders() });
    expect(blockedDelete.status).toBe(409);

    const zone = await api<{ id: number }>("/api/admin/zones", {
      method: "POST",
      headers: adminHeaders(),
      body: JSON.stringify({ name: "Bairro de Teste", feeCents: 600, etaMinMinutes: 30, etaMaxMinutes: 45, active: true, sortOrder: 99 }),
    });
    expect(zone.status).toBe(201);
    const updatedZone = await api<{ feeCents: number }>(`/api/admin/zones/${zone.body.id}`, {
      method: "PATCH",
      headers: adminHeaders(),
      body: JSON.stringify({ name: "Bairro de Teste", feeCents: 750, etaMinMinutes: 30, etaMaxMinutes: 50, active: true, sortOrder: 99 }),
    });
    expect(updatedZone.status).toBe(200);
    expect(updatedZone.body.feeCents).toBe(750);
    const removedZone = await api(`/api/admin/zones/${zone.body.id}`, { method: "DELETE", headers: adminHeaders() });
    expect(removedZone.status).toBe(200);
  });
});

describe("resumo do painel", () => {
  it("retorna indicadores e pedidos recentes", async () => {
    const summary = await api<AdminSummary>("/api/admin/summary", { headers: adminHeaders() });
    expect(summary.status).toBe(200);
    expect(summary.body.ordersToday).toBeGreaterThanOrEqual(3);
    expect(summary.body.recentOrders.length).toBeGreaterThan(0);
    expect(summary.body.paidRevenueTodayCents).toBeGreaterThan(0);
  });
});

describe("validações de segurança adicionais", () => {
  it("rejeita imagem de produto com URL http (não segura)", async () => {
    const bootstrap = await api<AdminBootstrapResponse>("/api/admin/bootstrap", { headers: adminHeaders() });
    const category = bootstrap.body.categories[0];
    const response = await api("/api/admin/products", {
      method: "POST",
      headers: adminHeaders(),
      body: JSON.stringify({
        categoryId: category.id,
        name: "Produto URL insegura",
        description: "Teste",
        priceCents: 1000,
        promoPriceCents: null,
        imageUrl: "http://exemplo.com/imagem.jpg",
        includes: "",
        active: true,
        available: true,
        featured: false,
        sortOrder: 0,
        optionGroups: [],
      }),
    });
    expect(response.status).toBe(422);
  });

  it("expira o link público do pedido após o prazo de validade", async () => {
    await setManualStatus("open");
    const created = await api<{ token: string }>("/api/orders", {
      method: "POST",
      body: JSON.stringify(
        deliveryOrder({
          fulfillment: "pickup",
          zoneId: null,
          address: null,
          paymentMethod: "cash",
          items: [{ productId: quentinha().id, quantity: 1, notes: "", optionIds: [] }],
        }),
      ),
    });
    expect(created.status).toBe(201);
    const expiredAt = new Date(Date.now() - 91 * 24 * 60 * 60 * 1000).toISOString();
    await db.run("UPDATE orders SET created_at = ? WHERE public_token = ?", [expiredAt, created.body.token]);

    const expired = await api(`/api/orders/${created.body.token}`);
    expect(expired.status).toBe(404);
  });
});
