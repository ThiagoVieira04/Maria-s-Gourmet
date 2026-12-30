import type {
  AdminBootstrapResponse,
  AdminOrdersResponse,
  AdminSummary,
  AdminUser,
  CategoryDto,
  CreateOrderPayload,
  OrderDto,
  OrderStatus,
  ProductDto,
  PublicStoreResponse,
  StoreSettings,
  StoreState,
  ZoneDto,
} from "../../shared/types";

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  signal?: AbortSignal;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, signal } = options;
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: "same-origin",
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError(0, "Não foi possível conectar. Verifique sua internet e tente novamente.", "NETWORK_ERROR");
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const errorBody = (data ?? {}) as { error?: string; code?: string; details?: unknown };
    if (response.status === 401 && path !== "/api/auth/login" && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("mg:unauthorized", { detail: { path } }));
    }
    throw new ApiError(
      response.status,
      errorBody.error ?? "Não foi possível concluir a operação.",
      errorBody.code,
      errorBody.details,
    );
  }

  return data as T;
}

/* ------------------------------- Público -------------------------------- */

export const getStore = () => request<PublicStoreResponse>("/api/store");

export const createOrder = (payload: CreateOrderPayload) =>
  request<{ token: string; code: string }>("/api/orders", { method: "POST", body: payload });

export const getOrder = (token: string, signal?: AbortSignal) =>
  request<OrderDto>(`/api/orders/${encodeURIComponent(token)}`, { signal });

export const markPixPaid = (token: string) =>
  request<OrderDto>(`/api/orders/${encodeURIComponent(token)}/pix-paid`, { method: "POST" });

/* --------------------------------- Auth --------------------------------- */

export const loginAdmin = (identifier: string, password: string) =>
  request<{ admin: AdminUser }>("/api/auth/login", { method: "POST", body: { identifier, password } });

export const logoutAdmin = () => request<{ ok: true }>("/api/auth/logout", { method: "POST" });

export const getMe = () => request<{ admin: AdminUser }>("/api/auth/me");

export const changeAdminUsername = (currentPassword: string, newUsername: string) =>
  request<{ ok: true; admin: AdminUser }>("/api/auth/change-username", {
    method: "POST",
    body: { currentPassword, newUsername },
  });

export const changeAdminPassword = (currentPassword: string, newPassword: string) =>
  request<{ ok: true }>("/api/auth/change-password", { method: "POST", body: { currentPassword, newPassword } });

/* -------------------------------- Admin --------------------------------- */

export const getAdminBootstrap = () => request<AdminBootstrapResponse>("/api/admin/bootstrap");

export const saveAdminSettings = (settings: StoreSettings) =>
  request<{ settings: StoreSettings; state: StoreState }>("/api/admin/settings", { method: "PUT", body: settings });

export const getAdminSummary = () => request<AdminSummary>("/api/admin/summary");

export const getAdminOrders = (params: { group?: string; q?: string } = {}) => {
  const search = new URLSearchParams();
  if (params.group && params.group !== "all") search.set("group", params.group);
  if (params.q && params.q.trim()) search.set("q", params.q.trim());
  const query = search.toString();
  return request<AdminOrdersResponse>(`/api/admin/orders${query ? `?${query}` : ""}`);
};

export const getAdminOrder = (id: number) => request<OrderDto>(`/api/admin/orders/${id}`);

export const updateOrderStatus = (id: number, status: OrderStatus, note = "") =>
  request<OrderDto>(`/api/admin/orders/${id}/status`, { method: "PATCH", body: { status, note } });

export const updateOrderPayment = (id: number, action: "confirm" | "reject") =>
  request<OrderDto>(`/api/admin/orders/${id}/payment`, { method: "POST", body: { action } });

export interface CategoryInput {
  name: string;
  description: string;
  sortOrder: number;
  active: boolean;
}

export interface OptionInput {
  name: string;
  priceCents: number;
  active: boolean;
  sortOrder: number;
}

export interface OptionGroupInput {
  name: string;
  minSelected: number;
  maxSelected: number;
  sortOrder: number;
  options: OptionInput[];
}

export interface ProductInput {
  categoryId: number;
  name: string;
  description: string;
  priceCents: number;
  promoPriceCents: number | null;
  imageUrl: string | null;
  includes: string;
  active: boolean;
  available: boolean;
  featured: boolean;
  sortOrder: number;
  optionGroups: OptionGroupInput[];
}

export interface ZoneInput {
  name: string;
  feeCents: number;
  etaMinMinutes: number;
  etaMaxMinutes: number;
  active: boolean;
  sortOrder: number;
}

export const createCategory = (input: CategoryInput) => request<CategoryDto>("/api/admin/categories", { method: "POST", body: input });
export const updateCategory = (id: number, input: CategoryInput) =>
  request<CategoryDto>(`/api/admin/categories/${id}`, { method: "PATCH", body: input });
export const deleteCategory = (id: number) => request<{ ok: true }>(`/api/admin/categories/${id}`, { method: "DELETE" });

export const createProduct = (input: ProductInput) => request<ProductDto>("/api/admin/products", { method: "POST", body: input });
export const updateProduct = (id: number, input: ProductInput) =>
  request<ProductDto>(`/api/admin/products/${id}`, { method: "PATCH", body: input });
export const deleteProduct = (id: number) => request<{ ok: true }>(`/api/admin/products/${id}`, { method: "DELETE" });

export const createZone = (input: ZoneInput) => request<ZoneDto>("/api/admin/zones", { method: "POST", body: input });
export const updateZone = (id: number, input: ZoneInput) => request<ZoneDto>(`/api/admin/zones/${id}`, { method: "PATCH", body: input });
export const deleteZone = (id: number) => request<{ ok: true }>(`/api/admin/zones/${id}`, { method: "DELETE" });

export async function uploadProductImage(file: File): Promise<{ url: string }> {
  const formData = new FormData();
  formData.append("file", file);
  let response: Response;
  try {
    response = await fetch("/api/admin/uploads", { method: "POST", credentials: "same-origin", body: formData });
  } catch {
    throw new ApiError(0, "Não foi possível enviar a imagem. Verifique sua conexão.", "NETWORK_ERROR");
  }
  const text = await response.text();
  const data = (text ? JSON.parse(text) : {}) as { url?: string; error?: string; code?: string };
  if (!response.ok) {
    if (response.status === 401) window.dispatchEvent(new CustomEvent("mg:unauthorized"));
    throw new ApiError(response.status, data.error ?? "Não foi possível enviar a imagem.", data.code);
  }
  return { url: data.url ?? "" };
}
