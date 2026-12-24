import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Bike,
  CheckCircle2,
  ChevronRight,
  Clock,
  QrCode,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import type { ManualStatus, OrderDto } from "../../shared/types";
import { Button, ErrorState, Spinner } from "../components/ui";
import { ApiError, saveAdminSettings } from "../lib/api";
import { cn, formatBRL, formatDateTime, relativeTime, STATUS_META } from "../lib/format";
import { ADMIN_KEYS, useAdminContext, useAdminSummary, useAdminTitle } from "./admin-context";
import { OrderDrawer } from "./OrderDrawer";

const MANUAL_OPTIONS: Array<{ value: ManualStatus; label: string; hint: string }> = [
  { value: "auto", label: "Automático", hint: "Segue os horários configurados" },
  { value: "open", label: "Aberto", hint: "Força a loja aberta agora" },
  { value: "closed", label: "Fechado", hint: "Pausa os pedidos temporariamente" },
];

function RecentOrderRow({ order, onOpen }: { order: OrderDto; onOpen: (id: number) => void }) {
  const meta = STATUS_META[order.status];
  return (
    <button
      type="button"
      onClick={() => order.id && onOpen(order.id)}
      className="flex w-full cursor-pointer items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-gold-100/40"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <p className="font-display text-base font-semibold text-wine-900">{order.code}</p>
          <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ring-inset", meta.tone)}>
            {meta.label}
          </span>
        </div>
        <p className="mt-0.5 truncate text-xs text-ink-soft">
          {order.customerName} • {order.fulfillment === "delivery" ? "Entrega" : "Retirada"} • {formatDateTime(order.createdAt)} ({relativeTime(order.createdAt)})
        </p>
      </div>
      <p className="shrink-0 text-sm font-bold text-wine-900">{formatBRL(order.totalCents)}</p>
      <ChevronRight className="size-4 shrink-0 text-ink-soft/50" />
    </button>
  );
}

export function AdminSummaryPage() {
  useAdminTitle("Resumo");
  const { admin, bootstrap } = useAdminContext();
  const queryClient = useQueryClient();
  const summaryQuery = useAdminSummary();
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const statusMutation = useMutation({
    mutationFn: async (manualStatus: ManualStatus) => {
      const result = await saveAdminSettings({ ...bootstrap.settings, manualStatus });
      return { manualStatus, result };
    },
    onSuccess: ({ manualStatus, result }) => {
      queryClient.setQueryData(ADMIN_KEYS.bootstrap, { ...bootstrap, settings: result.settings, state: result.state });
      void queryClient.invalidateQueries({ queryKey: ["store"] });
      void queryClient.invalidateQueries({ queryKey: ADMIN_KEYS.summary });
      toast.success(
        manualStatus === "open"
          ? "Loja aberta! Os clientes já podem fazer pedidos."
          : manualStatus === "closed"
            ? "Loja fechada temporariamente. Novos pedidos serão bloqueados."
            : "Status automático restaurado — a loja segue os horários configurados.",
      );
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível alterar o status da loja.");
    },
  });

  const { state, settings } = bootstrap;
  const summary = summaryQuery.data;
  const firstName = admin.name.split(" ")[0];

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold tracking-[0.2em] text-gold-600 uppercase">Painel da loja</p>
          <h1 className="mt-0.5 font-display text-3xl font-semibold text-wine-900">Olá, {firstName}!</h1>
          <p className="mt-1 text-sm text-ink-soft">
            {summary?.dateLabel ? `Hoje é ${summary.dateLabel}. ` : ""}Aqui está o resumo do movimento da loja.
          </p>
        </div>
        <Button variant="outline" onClick={() => void summaryQuery.refetch()} className="bg-white">
          {summaryQuery.isFetching ? <Spinner className="size-4" /> : <RefreshCw className="size-4" />}
          Atualizar
        </Button>
      </div>

      {/* Status da loja */}
      <section className="mt-6 overflow-hidden rounded-3xl border border-wine-700/8 bg-white shadow-[var(--shadow-card)]">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-start gap-3">
            <span
              className={cn(
                "grid size-12 shrink-0 place-items-center rounded-2xl",
                state.isOpen ? "bg-leaf-100 text-leaf-600" : "bg-red-50 text-red-600",
              )}
            >
              {state.isOpen ? <CheckCircle2 className="size-6" /> : <Clock className="size-6" />}
            </span>
            <div>
              <p className="text-xs font-bold tracking-wider text-ink-soft uppercase">Status da loja</p>
              <p className={cn("font-display text-xl font-semibold", state.isOpen ? "text-leaf-600" : "text-red-700")}>
                {state.isOpen ? "Aberta e recebendo pedidos" : "Fechada para pedidos"}
              </p>
              <p className="mt-0.5 text-sm text-ink-soft">{state.message}</p>
            </div>
          </div>
          <div className="rounded-2xl bg-cream-100 px-4 py-3 text-xs leading-relaxed text-ink-soft sm:max-w-56">
            Use o controle abaixo para abrir, fechar ou voltar ao horário automático sempre que precisar.
          </div>
        </div>
        <div className="grid gap-2 border-t border-wine-700/8 bg-cream-100/60 p-4 sm:grid-cols-3 sm:p-5">
          {MANUAL_OPTIONS.map((option) => {
            const active = settings.manualStatus === option.value;
            return (
              <button
                key={option.value}
                type="button"
                disabled={statusMutation.isPending}
                onClick={() => {
                  if (active) return;
                  statusMutation.mutate(option.value);
                }}
                className={cn(
                  "cursor-pointer rounded-2xl border-2 px-4 py-3 text-left transition-all disabled:cursor-wait disabled:opacity-70",
                  active ? "border-wine-700 bg-wine-700 text-cream-50 shadow-sm" : "border-wine-700/10 bg-white hover:border-gold-500",
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold">{option.label}</span>
                  {active ? <CheckCircle2 className="size-4 text-gold-400" /> : null}
                </span>
                <span className={cn("mt-0.5 block text-xs", active ? "text-cream-100/75" : "text-ink-soft")}>{option.hint}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Indicadores */}
      {summaryQuery.isLoading ? (
        <div className="mt-6 flex items-center justify-center gap-3 rounded-3xl border border-wine-700/8 bg-white py-14 text-ink-soft">
          <Spinner className="size-5" /> Carregando indicadores...
        </div>
      ) : summaryQuery.isError || !summary ? (
        <div className="mt-6 rounded-3xl border border-wine-700/8 bg-white">
          <ErrorState message="Não foi possível carregar o resumo." onRetry={() => void summaryQuery.refetch()} />
        </div>
      ) : (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-3xl border border-wine-700/8 bg-white p-5 shadow-[var(--shadow-card)]">
              <div className="flex items-center justify-between">
                <span className="grid size-10 place-items-center rounded-xl bg-wine-700/8 text-wine-700">
                  <ShoppingBag className="size-5" />
                </span>
                <span className="text-[11px] font-bold tracking-wider text-ink-soft uppercase">Hoje</span>
              </div>
              <p className="mt-4 font-display text-3xl font-semibold text-wine-900">{summary.ordersToday}</p>
              <p className="mt-0.5 text-sm text-ink-soft">Pedidos recebidos hoje</p>
            </div>

            <div className="rounded-3xl border border-wine-700/8 bg-white p-5 shadow-[var(--shadow-card)]">
              <div className="flex items-center justify-between">
                <span className="grid size-10 place-items-center rounded-xl bg-leaf-100 text-leaf-600">
                  <Wallet className="size-5" />
                </span>
                <span className="text-[11px] font-bold tracking-wider text-ink-soft uppercase">Hoje</span>
              </div>
              <p className="mt-4 font-display text-3xl font-semibold text-wine-900">{formatBRL(summary.paidRevenueTodayCents)}</p>
              <p className="mt-0.5 text-sm text-ink-soft">Recebido (pagamentos confirmados)</p>
            </div>

            <div className="rounded-3xl border border-wine-700/8 bg-white p-5 shadow-[var(--shadow-card)]">
              <div className="flex items-center justify-between">
                <span className="grid size-10 place-items-center rounded-xl bg-amber-100 text-amber-700">
                  <QrCode className="size-5" />
                </span>
                <Link to="/admin/pedidos" className="text-[11px] font-bold text-wine-700 hover:text-gold-600">
                  Ver pedidos →
                </Link>
              </div>
              <p className="mt-4 font-display text-3xl font-semibold text-wine-900">{summary.pendingPixCount}</p>
              <p className="mt-0.5 text-sm text-ink-soft">
                PIX aguardando conferência
                {summary.awaitingPaymentCount > 0 ? (
                  <span className="block text-xs text-ink-soft/80">+ {summary.awaitingPaymentCount} aguardando o cliente pagar</span>
                ) : null}
              </p>
            </div>

            <div className="rounded-3xl border border-wine-700/8 bg-white p-5 shadow-[var(--shadow-card)]">
              <div className="flex items-center justify-between">
                <span className="grid size-10 place-items-center rounded-xl bg-sky-100 text-sky-700">
                  <Bike className="size-5" />
                </span>
                <span className="text-[11px] font-bold tracking-wider text-ink-soft uppercase">Agora</span>
              </div>
              <p className="mt-4 font-display text-3xl font-semibold text-wine-900">{summary.activeOrders}</p>
              <p className="mt-0.5 text-sm text-ink-soft">Pedidos em andamento na cozinha/entrega</p>
            </div>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-[1.35fr_1fr]">
            {/* Pedidos recentes */}
            <section className="rounded-3xl border border-wine-700/8 bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-xl font-semibold text-wine-900">Pedidos recentes</h2>
                <Link to="/admin/pedidos" className="inline-flex items-center gap-1 text-sm font-bold text-wine-700 hover:text-gold-600">
                  Ver todos <ArrowRight className="size-4" />
                </Link>
              </div>
              {summary.recentOrders.length === 0 ? (
                <div className="mt-4 rounded-2xl border border-dashed border-wine-700/15 px-5 py-10 text-center">
                  <p className="font-display text-lg font-semibold text-wine-900">Ainda não há pedidos</p>
                  <p className="mx-auto mt-1 max-w-xs text-sm leading-relaxed text-ink-soft">
                    Compartilhe o link da loja com seus clientes. Os pedidos aparecerão aqui em tempo real.
                  </p>
                </div>
              ) : (
                <div className="-mx-3 mt-3 divide-y divide-wine-700/6">
                  {summary.recentOrders.map((order) => (
                    <RecentOrderRow key={order.id ?? order.token} order={order} onOpen={setSelectedId} />
                  ))}
                </div>
              )}
            </section>

            <div className="space-y-5">
              {/* Ticket médio e mais vendidos */}
              <section className="rounded-3xl border border-wine-700/8 bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
                <div className="flex items-center gap-2.5">
                  <span className="grid size-9 place-items-center rounded-xl bg-gold-100 text-gold-700">
                    <TrendingUp className="size-4.5" />
                  </span>
                  <div>
                    <h2 className="font-display text-lg leading-tight font-semibold text-wine-900">Mais pedidos hoje</h2>
                    <p className="text-xs text-ink-soft">Ticket médio: {formatBRL(summary.averageTicketCents)}</p>
                  </div>
                </div>
                {summary.topProducts.length === 0 ? (
                  <p className="mt-4 text-sm text-ink-soft">Sem vendas registradas hoje até agora.</p>
                ) : (
                  <ol className="mt-4 space-y-3">
                    {summary.topProducts.map((product, index) => (
                      <li key={product.name} className="flex items-center gap-3">
                        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-wine-700/8 font-display text-sm font-semibold text-wine-700">
                          {index + 1}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{product.name}</span>
                        <span className="shrink-0 rounded-full bg-cream-200 px-2.5 py-0.5 text-xs font-bold text-wine-700">
                          {product.quantity} {product.quantity === 1 ? "un." : "un."}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </section>

              <section className="rounded-3xl border border-wine-700/8 bg-cream-100 p-5 sm:p-6">
                <h2 className="font-display text-lg font-semibold text-wine-900">Atalhos</h2>
                <div className="mt-3 grid gap-2">
                  <Link to="/admin/cardapio" className="flex items-center justify-between rounded-xl bg-white px-4 py-3 text-sm font-bold text-wine-700 shadow-sm transition-colors hover:bg-gold-100/60">
                    Gerenciar cardápio <ChevronRight className="size-4" />
                  </Link>
                  <Link to="/admin/entrega" className="flex items-center justify-between rounded-xl bg-white px-4 py-3 text-sm font-bold text-wine-700 shadow-sm transition-colors hover:bg-gold-100/60">
                    Bairros e taxas de entrega <ChevronRight className="size-4" />
                  </Link>
                  <Link to="/admin/configuracoes" className="flex items-center justify-between rounded-xl bg-white px-4 py-3 text-sm font-bold text-wine-700 shadow-sm transition-colors hover:bg-gold-100/60">
                    Horários, PIX e dados da loja <ChevronRight className="size-4" />
                  </Link>
                </div>
              </section>
            </div>
          </div>
        </>
      )}

      <OrderDrawer orderId={selectedId} onClose={() => setSelectedId(null)} />
    </div>
  );
}
