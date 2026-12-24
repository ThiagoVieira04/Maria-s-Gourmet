export type Fulfillment = "delivery" | "pickup";
export type PaymentMethod = "pix" | "cash" | "card";
export type PaymentStatus = "pending" | "review" | "paid";
export type CardType = "debit" | "credit";

export type OrderStatus =
  | "awaiting_payment"
  | "payment_review"
  | "received"
  | "preparing"
  | "out_for_delivery"
  | "ready_for_pickup"
  | "delivered"
  | "picked_up"
  | "cancelled";

export type ManualStatus = "auto" | "open" | "closed";

export interface StoreInfo {
  name: string;
  tagline: string;
  description: string;
  whatsapp: string;
  addressLine: string;
  city: string;
  state: string;
  instagram: string;
}

export interface HoursDay {
  /** 0 = domingo ... 6 = sábado */
  day: number;
  closed: boolean;
  open: string;
  close: string;
}

export interface DeliverySettings {
  enabled: boolean;
  pickupEnabled: boolean;
  minOrderCents: number;
  pickupAddress: string;
  pickupInstructions: string;
}

export interface PixSettings {
  keyType: "cpf";
  key: string;
  beneficiary: string;
  city: string;
}

export interface PaymentSettings {
  pixEnabled: boolean;
  cashEnabled: boolean;
  cardEnabled: boolean;
  pix: PixSettings;
}

export interface StoreSettings {
  store: StoreInfo;
  hours: HoursDay[];
  manualStatus: ManualStatus;
  delivery: DeliverySettings;
  payments: PaymentSettings;
  demoData: boolean;
}

export interface PublicPaymentSettings {
  pixEnabled: boolean;
  cashEnabled: boolean;
  cardEnabled: boolean;
}

export type PublicStoreSettings = Omit<StoreSettings, "payments"> & {
  payments: PublicPaymentSettings;
};

export interface StoreState {
  isOpen: boolean;
  message: string;
  nextOpening: { day: number; time: string } | null;
}

export interface CategoryDto {
  id: number;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface OptionDto {
  id: number;
  name: string;
  priceCents: number;
  active: boolean;
  sortOrder: number;
}

export interface OptionGroupDto {
  id: number;
  name: string;
  minSelected: number;
  maxSelected: number;
  sortOrder: number;
  options: OptionDto[];
}

export interface ProductDto {
  id: number;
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
  optionGroups: OptionGroupDto[];
  createdAt?: string;
  updatedAt?: string;
}

export interface ZoneDto {
  id: number;
  name: string;
  feeCents: number;
  etaMinMinutes: number;
  etaMaxMinutes: number;
  active: boolean;
  sortOrder: number;
}

export interface PublicStoreResponse {
  settings: PublicStoreSettings;
  state: StoreState;
  categories: CategoryDto[];
  products: ProductDto[];
  zones: ZoneDto[];
  deliveryEta: { minMinutes: number; maxMinutes: number } | null;
}

export interface AdminBootstrapResponse {
  settings: StoreSettings;
  state: StoreState;
  categories: CategoryDto[];
  products: ProductDto[];
  zones: ZoneDto[];
  admin: AdminUser;
}

export interface AdminUser {
  id: number;
  name: string;
  email: string;
}

export interface OrderItemOption {
  group: string;
  name: string;
  priceCents: number;
}

export interface OrderItemDto {
  id?: number;
  productId: number | null;
  name: string;
  imageUrl: string | null;
  unitPriceCents: number;
  quantity: number;
  notes: string;
  options: OrderItemOption[];
  lineTotalCents: number;
}

export interface OrderAddress {
  cep: string;
  street: string;
  number: string;
  complement: string;
  neighborhoodName: string;
  city: string;
  state: string;
  reference: string;
}

export interface StatusHistoryDto {
  status: OrderStatus;
  note: string;
  createdAt: string;
}

export interface PixPaymentInfo {
  payload: string;
  qrCodeDataUrl: string;
  beneficiary: string;
  amountCents: number;
  txid: string;
}

export interface OrderDto {
  id?: number;
  token: string;
  code: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  fulfillment: Fulfillment;
  customerName: string;
  customerPhone: string;
  address: OrderAddress | null;
  zoneId: number | null;
  zoneName: string | null;
  deliveryFeeCents: number;
  subtotalCents: number;
  totalCents: number;
  notes: string;
  changeForCents: number | null;
  cardType: CardType | null;
  pix: PixPaymentInfo | null;
  items: OrderItemDto[];
  history: StatusHistoryDto[];
  createdAt: string;
  updatedAt: string;
  paidAt: string | null;
}

export interface CreateOrderPayload {
  customer: {
    name: string;
    phone: string;
  };
  fulfillment: Fulfillment;
  zoneId: number | null;
  address: OrderAddress | null;
  paymentMethod: PaymentMethod;
  changeForCents: number | null;
  cardType: CardType | null;
  notes: string;
  items: Array<{
    productId: number;
    quantity: number;
    notes: string;
    optionIds: number[];
  }>;
}

export interface AdminSummary {
  dateLabel: string;
  ordersToday: number;
  paidRevenueTodayCents: number;
  activeOrders: number;
  pendingPixCount: number;
  awaitingPaymentCount: number;
  averageTicketCents: number;
  topProducts: Array<{ name: string; quantity: number }>;
  recentOrders: OrderDto[];
}

export interface AdminOrdersResponse {
  orders: OrderDto[];
}

export class ApiErrorBody {
  error!: string;
  code?: string;
  details?: unknown;
}
