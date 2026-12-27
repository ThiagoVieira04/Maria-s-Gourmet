import { useQuery } from "@tanstack/react-query";
import { Bike, ChevronRight, Inbox, QrCode, RefreshCw, Search, Store, X } from "lucide-react";
import { useDeferredValue, useState } from "react";
import type { OrderDto } from "../../shared/types";
import { Badge, ErrorState, Spinner } from "../components/ui";
import { getAdminOrders } from "../lib/api";
import {
  cn,
  formatBRL,
  formatDateTime,
  paymentMethodLabel,
  relativeTime,
  STATUS_META,
} from "../lib/format";
import { ADMIN_KEYS, useAdminSummary, useAdminTitle } from "./admin-context";
import { OrderDrawer } from "./OrderDrawer";

const GROUPS = [
  { value: "all", label: "Todos" },
  { value: "pending_pix", label: "PIX em conferência" },
  { value: "awaiting_pix", label: "Aguardando PIX" },
  { value: "active", label: "Em andamento" },
  { value: "done", label: "Finalizados" },
  { value: "cancelled", label: "Cancelados" },
] as const;

type Group = (typeof GROUPS)[number]["value"];

function PaymentCell({ order }: { order: OrderDto }) {
  return (
    <div>
      <p className="text-sm font-semibold text-fg">{paymentMethodLabel(order.paymentMethod, order.cardType, order.fulfillment)}</p>
      <p
        className={cn(
          "mt-0.5 text-xs font-bold",
          order.paymentStatus === "paid" ? "text-success" : order.paymentStatus === "review" ? "text-warning" : "text-fg-soft",
        )}
      >
        {order.paymentStatus === "paid" ? "Pago" : order.paymentStatus === "review" ? "Em conferência" : "A receber"}
      </p>
    </div>
  );
}

function StatusPill({ order }: { order: OrderDto }) {
  const meta = STATUS_META[order.status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-inset", meta.tone)}>
      <span className="size-1.5 rounded-full bg-current" /> {meta.label}
    </span>
  );
}

export function AdminOrdersPage() {
  useAdminTitle("Pedidos");
  const [group, setGroup] = useState<Group>("all");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search.trim());
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const summaryQuery = useAdminSummary();
  const ordersQuery = useQuery({
    queryKey: ADMIN_KEYS.orders(group, deferredSearch),
    queryFn: () => getAdminOrders({ group, q: deferredSearch }),
    refetchInterval: 8000,
    refetchOnWindowFocus: true,
  });

  const orders = ordersQuery.data?.orders ?? [];

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold tracking-[0.2em] text-accent uppercase">Operação</p>
          <h1 className="mt-0.5 font-display text-3xl font-semibold text-heading">Pedidos</h1>
          <p className="mt-1 text-sm text-fg-soft">
            A lista atualiza sozinha a cada 8 segundos. Toque em um pedido para ver os detalhes e avançar o status.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void ordersQuery.refetch()}
          className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-sm font-bold text-brand-fg transition-colors hover:bg-primary-soft"
        >
          {ordersQuery.isFetching ? <Spinner className="size-4" /> : <RefreshCw className="size-4" />}
          Atualizar
        </button>
      </div>

      {/* Filtros */}
      <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="no-scrollbar -mx-1 flex min-w-0 gap-2 overflow-x-auto px-1 py-0.5">
          {GROUPS.map((item) => {
            const active = group === item.value;
            const count =
              item.value === "pending_pix" && summaryQuery.data?.pendingPixCount
                ? summaryQuery.data.pendingPixCount
                : item.value === "awaiting_pix" && summaryQuery.data?.awaitingPaymentCount
                  ? summaryQuery.data.awaitingPaymentCount
                  : null;
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => setGroup(item.value)}
                aria-pressed={active}
                className={cn(
                  "inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-sm font-bold whitespace-nowrap transition-all",
                  active
                    ? "border-primary bg-primary text-cream-50 shadow-sm"
                    : "border-line bg-surface text-brand-fg hover:border-gold-500 hover:bg-accent-soft/60",
                )}
              >
                {item.label}
                {count !== null && count > 0 ? (
                  <span
                    className={cn(
                      "grid min-w-5 place-items-center rounded-full px-1.5 text-[11px] leading-5 font-extrabold",
                      active ? "bg-gold-500 text-wine-900" : "bg-gold-500/90 text-wine-900",
                    )}
                  >
                    {count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="relative shrink-0 lg:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-fg-soft/60" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar código, nome ou telefone"
            aria-label="Buscar pedidos"
            className="h-11 w-full rounded-2xl border border-line bg-surface pr-12 pl-10 text-sm text-fg placeholder:text-fg-soft/85 focus:border-gold-500 focus:ring-2 focus:ring-gold-400/35 focus:outline-none"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Limpar busca"
              className="absolute top-1/2 right-0.5 grid size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-fg-soft hover:bg-primary-soft"
            >
              <X className="size-4" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Lista */}
      <div className="mt-5">
        <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {!ordersQuery.isLoading && !ordersQuery.isError
            ? `${orders.length} ${orders.length === 1 ? "pedido encontrado" : "pedidos encontrados"}.`
            : ""}
        </p>
        {ordersQuery.isLoading ? (
          <div className="flex flex-col items-center gap-3 rounded-3xl border border-line bg-surface py-16 text-fg-soft">
            <Spinner className="size-6" />
            <p className="text-sm">Carregando pedidos...</p>
          </div>
        ) : ordersQuery.isError ? (
          <div className="rounded-3xl border border-line bg-surface">
            <ErrorState message="Não foi possível carregar os pedidos." onRetry={() => void ordersQuery.refetch()} />
          </div>
        ) : orders.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-line-strong bg-surface px-6 py-14 text-center">
            <div className="grid size-14 place-items-center rounded-full bg-primary-soft text-brand-fg">
              <Inbox className="size-6" />
            </div>
            <h2 className="font-display text-xl font-semibold text-heading">Nenhum pedido por aqui</h2>
            <p className="max-w-sm text-sm leading-relaxed text-fg-soft">
              {deferredSearch
                ? `Não encontramos pedidos para “${deferredSearch}”. Tente outro código, nome ou telefone.`
                : "Quando um cliente fizer um pedido, ele aparece nesta lista automaticamente."}
            </p>
          </div>
        ) : (
          <>
            {/* Tabela desktop */}
            <div className="hidden overflow-hidden rounded-3xl border border-line bg-surface shadow-[var(--shadow-card)] lg:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-surface-2/70 text-[11px] font-bold tracking-wider text-fg-soft uppercase">
                  <tr>
                    <th className="px-5 py-3.5">Pedido</th>
                    <th className="px-4 py-3.5">Cliente</th>
                    <th className="px-4 py-3.5">Entrega</th>
                    <th className="px-4 py-3.5">Pagamento</th>
                    <th className="px-4 py-3.5 text-right">Total</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-3 py-3.5" aria-label="Abrir" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {orders.map((order) => (
                    <tr
                      key={order.id ?? order.token}
                      onClick={() => order.id && setSelectedId(order.id)}
                      className="cursor-pointer transition-colors hover:bg-accent-soft/35"
                    >
                      <td className="px-5 py-3.5 align-middle">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            if (order.id) setSelectedId(order.id);
                          }}
                          className="inline-flex min-h-11 cursor-pointer items-center font-display text-base font-semibold text-heading hover:text-accent"
                        >
                          {order.code}
                        </button>
                        <p className="text-xs text-fg-soft">
                          {formatDateTime(order.createdAt)} · {relativeTime(order.createdAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 align-middle">
                        <p className="font-semibold text-fg">{order.customerName}</p>
                        <p className="text-xs text-fg-soft">{order.items.reduce((sum, item) => sum + item.quantity, 0)} itens</p>
                      </td>
                      <td className="px-4 py-3.5 align-middle">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-fg">
                          {order.fulfillment === "delivery" ? <Bike className="size-3.5" /> : <Store className="size-3.5" />}
                          {order.fulfillment === "delivery" ? "Entrega" : "Retirada"}
                        </span>
                        {order.fulfillment === "delivery" && order.zoneName ? (
                          <p className="mt-0.5 max-w-36 truncate text-xs text-fg-soft">{order.zoneName}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5 align-middle">
                        <PaymentCell order={order} />
                      </td>
                      <td className="px-4 py-3.5 text-right align-middle font-bold text-heading">{formatBRL(order.totalCents)}</td>
                      <td className="px-4 py-3.5 align-middle">
                        <div className="flex flex-col items-start gap-1">
                          <StatusPill order={order} />
                          {order.status === "payment_review" ? (
                            <p className="inline-flex items-center gap-1 text-[11px] font-bold text-warning">
                              <QrCode className="size-3" /> conferir PIX
                            </p>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-right align-middle">
                        <ChevronRight className="ml-auto size-4 text-fg-soft/50" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Cards mobile */}
            <ul className="space-y-3 lg:hidden">
              {orders.map((order) => (
                <li key={order.id ?? order.token}>
                  <button
                    type="button"
                    onClick={() => order.id && setSelectedId(order.id)}
                    className="w-full cursor-pointer rounded-2xl border border-line bg-surface p-4 text-left shadow-[var(--shadow-card)] transition-colors active:bg-surface-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-display text-lg leading-tight font-semibold text-heading">{order.code}</p>
                        <p className="text-xs text-fg-soft">
                          {formatDateTime(order.createdAt)} · {relativeTime(order.createdAt)}
                        </p>
                      </div>
                      <StatusPill order={order} />
                    </div>
                    <p className="mt-2.5 text-sm font-semibold text-fg">{order.customerName}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-soft">
                      <span className="inline-flex items-center gap-1 font-semibold text-brand-fg">
                        {order.fulfillment === "delivery" ? <Bike className="size-3.5" /> : <Store className="size-3.5" />}
                        {order.fulfillment === "delivery" ? "Entrega" : "Retirada"}
                      </span>
                      <span>{paymentMethodLabel(order.paymentMethod, order.cardType, order.fulfillment)}</span>
                      <span
                        className={cn(
                          "font-bold",
                          order.paymentStatus === "paid" ? "text-success" : order.paymentStatus === "review" ? "text-warning" : "",
                        )}
                      >
                        {order.paymentStatus === "paid" ? "Pago" : order.paymentStatus === "review" ? "Em conferência" : "A receber"}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-dashed border-line pt-2.5">
                      <span className="text-xs text-fg-soft">{order.items.reduce((sum, item) => sum + item.quantity, 0)} itens</span>
                      <span className="inline-flex items-center gap-1.5 font-bold text-heading">
                        <Badge className="bg-surface-3 text-fg-soft">{formatBRL(order.totalCents)}</Badge>
                        <ChevronRight className="size-4 text-fg-soft/60" />
                      </span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <OrderDrawer orderId={selectedId} onClose={() => setSelectedId(null)} />
    </div>
  );
}
