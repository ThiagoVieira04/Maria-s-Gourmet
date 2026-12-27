import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { OrderStatus, PaymentMethod, PaymentStatus } from "../../shared/types";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

const brlFormatter = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function formatBRL(cents: number): string {
  return brlFormatter.format((cents || 0) / 100);
}

export function onlyDigits(value: string): string {
  return value.replace(/\D+/g, "");
}

/** Converte texto digitado em centavos (ex.: "12,50" → 1250). */
export function parseCurrencyToCents(value: string): number {
  const cleaned = value.replace(/[^\d,.-]/g, "").trim();
  if (!cleaned) return 0;
  const normalized = cleaned.includes(",")
    ? cleaned.replace(/\./g, "").replace(",", ".")
    : cleaned.replace(/^(\d+)\.(\d{1,2})$/, "$1,$2").replace(/\./g, "").replace(",", ".");
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.round(parsed * 100);
}

export function centsToInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "";
  return (cents / 100).toFixed(2).replace(".", ",");
}

export function formatPhone(value: string): string {
  const digits = onlyDigits(value).slice(0, 11);
  if (digits.length <= 2) return digits.length ? `(${digits}` : "";
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function formatCep(value: string): string {
  const digits = onlyDigits(value).slice(0, 8);
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
}

export function formatCpf(value: string): string {
  const digits = onlyDigits(value).slice(0, 11);
  return digits
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1-$2");
}

function toDate(value: string | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

export function formatDateTime(value: string | Date): string {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatTime(value: string | Date): string {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatDayMonth(value: string | Date): string {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "short",
  })
    .format(date)
    .replace(".", "");
}

export function relativeTime(value: string): string {
  const date = new Date(value);
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return "agora mesmo";
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "há 1 dia" : `há ${days} dias`;
}

export const WEEKDAYS = [
  { day: 0, label: "Domingo", short: "Dom" },
  { day: 1, label: "Segunda-feira", short: "Seg" },
  { day: 2, label: "Terça-feira", short: "Ter" },
  { day: 3, label: "Quarta-feira", short: "Qua" },
  { day: 4, label: "Quinta-feira", short: "Qui" },
  { day: 5, label: "Sexta-feira", short: "Sex" },
  { day: 6, label: "Sábado", short: "Sáb" },
] as const;

export const STATUS_META: Record<OrderStatus, { label: string; tone: string; description: string }> = {
  awaiting_payment: {
    label: "Aguardando pagamento",
    tone: "bg-accent-soft text-accent-strong ring-gold-400/50",
    description: "Estamos aguardando a confirmação do seu PIX.",
  },
  payment_review: {
    label: "Conferindo pagamento",
    tone: "bg-warning-soft text-warning ring-warning-line",
    description: "Você avisou que pagou. A loja está conferindo o PIX no app do banco.",
  },
  received: {
    label: "Pedido recebido",
    tone: "bg-primary-soft text-brand-fg ring-primary/30",
    description: "Recebemos seu pedido e ele já entrou na fila da cozinha.",
  },
  preparing: {
    label: "Em preparo",
    tone: "bg-progress-soft text-progress ring-progress-line",
    description: "Sua quentinha está sendo preparada com carinho.",
  },
  out_for_delivery: {
    label: "Saiu para entrega",
    tone: "bg-info-soft text-info ring-info-line",
    description: "Seu pedido saiu para entrega. Já, já chega aí!",
  },
  ready_for_pickup: {
    label: "Pronto para retirada",
    tone: "bg-success-soft text-success ring-success-line",
    description: "Seu pedido está pronto para retirar no endereço combinado.",
  },
  delivered: {
    label: "Entregue",
    tone: "bg-success-soft text-success ring-success-line",
    description: "Pedido entregue. Bom apetite!",
  },
  picked_up: {
    label: "Retirado",
    tone: "bg-success-soft text-success ring-success-line",
    description: "Pedido retirado. Bom apetite!",
  },
  cancelled: {
    label: "Cancelado",
    tone: "bg-danger-soft text-danger ring-danger-line",
    description: "Este pedido foi cancelado.",
  },
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: "PIX",
  cash: "Dinheiro",
  card: "Cartão",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: "A receber",
  review: "Em conferência",
  paid: "Pago",
};

export function paymentMethodLabel(method: PaymentMethod, cardType?: "debit" | "credit" | null, fulfillment?: "delivery" | "pickup"): string {
  if (method === "pix") return "PIX";
  if (method === "cash") return `Dinheiro${fulfillment === "pickup" ? " na retirada" : " na entrega"}`;
  const type = cardType === "credit" ? "Crédito" : cardType === "debit" ? "Débito" : "Cartão";
  return `${type}${fulfillment === "pickup" ? " na retirada" : " na entrega"}`;
}

export function whatsappLink(phone: string, message: string): string {
  const digits = onlyDigits(phone);
  const withCountry = digits.length <= 11 ? `55${digits}` : digits;
  return `https://wa.me/${withCountry}?text=${encodeURIComponent(message)}`;
}

export function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}
