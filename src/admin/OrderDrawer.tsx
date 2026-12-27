import * as Dialog from "@radix-ui/react-dialog";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Banknote,
  Bike,
  CheckCircle2,
  ChefHat,
  Clock,
  Copy,
  CreditCard,
  MapPin,
  MessageCircle,
  PackageCheck,
  Phone,
  Printer,
  QrCode,
  Store,
  X,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { OrderDto, OrderStatus } from "../../shared/types";
import { Button, Spinner, Textarea, useFocusReturn } from "../components/ui";
import { ApiError, getAdminOrder, updateOrderPayment, updateOrderStatus } from "../lib/api";
import {
  cn,
  formatBRL,
  formatCpf,
  formatDateTime,
  formatPhone,
  paymentMethodLabel,
  PAYMENT_STATUS_LABELS,
  relativeTime,
  STATUS_META,
  whatsappLink,
} from "../lib/format";
import { ADMIN_KEYS, useAdminContext } from "./admin-context";
import { printComanda } from "./print-comanda";

const FINAL_STATUSES: OrderStatus[] = ["delivered", "picked_up", "cancelled"];

function nextWorkflowAction(order: OrderDto): { status: OrderStatus; label: string } | null {
  switch (order.status) {
    case "received":
      return { status: "preparing", label: "Iniciar preparo" };
    case "preparing":
      return order.fulfillment === "delivery"
        ? { status: "out_for_delivery", label: "Saiu para entrega" }
        : { status: "ready_for_pickup", label: "Pronto para retirada" };
    case "out_for_delivery":
      return { status: "delivered", label: "Marcar como entregue" };
    case "ready_for_pickup":
      return { status: "picked_up", label: "Marcar como retirado" };
    default:
      return null;
  }
}

function OrderBody({ orderId }: { orderId: number }) {
  const { bootstrap } = useAdminContext();
  const queryClient = useQueryClient();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  const orderQuery = useQuery({
    queryKey: ADMIN_KEYS.order(orderId),
    queryFn: () => getAdminOrder(orderId),
    refetchInterval: 6000,
    refetchOnWindowFocus: true,
  });

  const mutation = useMutation({
    mutationFn: async (input: { kind: "status"; status: OrderStatus; note?: string } | { kind: "payment"; action: "confirm" | "reject" }) => {
      if (input.kind === "status") return updateOrderStatus(orderId, input.status, input.note ?? "");
      return updateOrderPayment(orderId, input.action);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(ADMIN_KEYS.order(orderId), updated);
      void queryClient.invalidateQueries({ queryKey: ["admin", "orders"] });
      void queryClient.invalidateQueries({ queryKey: ADMIN_KEYS.summary });
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível atualizar o pedido. Tente novamente.");
      void orderQuery.refetch();
    },
  });

  function changeStatus(status: OrderStatus, note = "", successMessage?: string) {
    mutation.mutate(
      { kind: "status", status, note },
      {
        onSuccess: (updated) => {
          queryClient.setQueryData(ADMIN_KEYS.order(orderId), updated);
          void queryClient.invalidateQueries({ queryKey: ["admin", "orders"] });
          void queryClient.invalidateQueries({ queryKey: ADMIN_KEYS.summary });
          setCancelOpen(false);
          setCancelReason("");
          toast.success(successMessage ?? `Pedido atualizado: ${STATUS_META[status].label}.`);
        },
      },
    );
  }

  function changePayment(action: "confirm" | "reject") {
    mutation.mutate(
      { kind: "payment", action },
      {
        onSuccess: (updated) => {
          queryClient.setQueryData(ADMIN_KEYS.order(orderId), updated);
          void queryClient.invalidateQueries({ queryKey: ["admin", "orders"] });
          void queryClient.invalidateQueries({ queryKey: ADMIN_KEYS.summary });
          toast.success(
            action === "confirm"
              ? updated.paymentMethod === "pix"
                ? "Pagamento PIX confirmado! Pedido recebido na cozinha."
                : "Pagamento confirmado."
              : "Pagamento não localizado. O pedido voltou para “Aguardando pagamento”.",
          );
        },
      },
    );
  }

  if (orderQuery.isLoading) {
    return (
      <div className="flex h-full min-h-60 flex-col items-center justify-center gap-3 text-fg-soft">
        <Spinner className="size-6" />
        <p className="text-sm">Carregando pedido...</p>
      </div>
    );
  }

  if (orderQuery.isError || !orderQuery.data) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="text-sm text-fg-soft">Não foi possível carregar os detalhes deste pedido.</p>
        <Button variant="outline" onClick={() => void orderQuery.refetch()}>
          Tentar novamente
        </Button>
      </div>
    );
  }

  const order = orderQuery.data;
  const meta = STATUS_META[order.status];
  const isDelivery = order.fulfillment === "delivery";
  const isPix = order.paymentMethod === "pix";
  const isFinal = FINAL_STATUSES.includes(order.status);
  const nextAction = nextWorkflowAction(order);
  const busy = mutation.isPending;
  const pixSettings = bootstrap.settings.payments.pix;
  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const contactMessage = `Olá, ${order.customerName.split(" ")[0]}! Estou entrando em contato sobre o seu pedido ${order.code} (${bootstrap.settings.store.name}).`;

  async function copyPix() {
    if (!order.pix) return;
    try {
      await navigator.clipboard.writeText(order.pix.payload);
      toast.success("Código PIX copiado.");
    } catch {
      toast.error("Não foi possível copiar o código PIX.");
    }
  }

  const awaitingPix = order.status === "awaiting_payment" || order.status === "payment_review";
  const pendingOfflinePayment = !isPix && order.paymentStatus !== "paid" && !isFinal;
  const workflowActionLabel =
    nextAction?.status === "preparing"
      ? "Iniciar preparo"
      : nextAction?.status === "out_for_delivery"
        ? "Saiu para entrega"
        : nextAction?.status === "ready_for_pickup"
          ? "Pronto para retirada"
          : nextAction?.status === "delivered"
            ? "Marcar como entregue"
            : nextAction?.status === "picked_up"
              ? "Marcar como retirado"
              : "";

  return (
    <>
      <div className="flex items-start justify-between gap-4 border-b border-line bg-surface px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <p className="text-xs font-bold tracking-[0.2em] text-accent uppercase">Pedido</p>
          <Dialog.Title className="mt-0.5 font-display text-2xl leading-tight font-semibold text-heading">
            {order.code}
            <span className="ml-2 align-middle text-sm font-sans font-medium text-fg-soft">{relativeTime(order.createdAt)}</span>
          </Dialog.Title>
          <Dialog.Description className="mt-1 flex flex-wrap items-center gap-2 text-sm text-fg-soft">
            <span>{formatDateTime(order.createdAt)}</span>
            <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset", meta.tone)}>
              <span className="size-1.5 rounded-full bg-current" /> {meta.label}
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset",
                order.paymentStatus === "paid"
                  ? "bg-success-soft text-success ring-success-line"
                  : order.paymentStatus === "review"
                    ? "bg-warning-soft text-warning ring-warning-line/70"
                    : "bg-surface-3 text-fg-soft ring-line",
              )}
            >
              {PAYMENT_STATUS_LABELS[order.paymentStatus]}
            </span>
          </Dialog.Description>
        </div>
        <Dialog.Close asChild>
          <button
            type="button"
            aria-label="Fechar detalhes do pedido"
            className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-primary-soft text-brand-fg transition-colors hover:bg-primary-soft-hover"
          >
            <X className="size-5" />
          </button>
        </Dialog.Close>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-surface-2/60 px-5 py-5 sm:px-6">
        {/* Alerta de PIX */}
        {order.status === "payment_review" ? (
          <div className="rounded-2xl border-2 border-warning-line bg-warning-soft p-4">
            <p className="flex items-start gap-2 text-sm font-bold text-warning">
              <Clock className="mt-0.5 size-4.5 shrink-0" />
              O cliente avisou que pagou. Confira o PIX no app do banco antes de confirmar.
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-warning">
              Verifique o recebimento de <strong>{formatBRL(order.totalCents)}</strong> na conta de {pixSettings.beneficiary} (chave CPF{" "}
              {formatCpf(pixSettings.key)}) pelo app do Mercado Pago. Só depois clique em <strong>Confirmar pagamento PIX</strong>.
            </p>
            {order.pix?.txid ? (
              <p className="mt-2 inline-flex items-center gap-2 rounded-lg bg-surface/70 px-2.5 py-1 font-mono text-xs font-bold text-warning">
                <QrCode className="size-3.5" /> Identificador: {order.pix.txid}
              </p>
            ) : null}
          </div>
        ) : null}

        {order.status === "awaiting_payment" ? (
          <div className="rounded-2xl border border-gold-400/50 bg-accent-soft/70 p-4">
            <p className="flex items-start gap-2 text-sm font-bold text-accent-strong">
              <QrCode className="mt-0.5 size-4.5 shrink-0" />
              Aguardando o pagamento do PIX pelo cliente
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-accent-strong">
              O pedido só entra na cozinha depois que você confirmar o recebimento. O cliente ainda não tocou em “Já fiz o pagamento” — se o
              valor já aparecer no app do banco, você pode confirmar manualmente.
            </p>
            {order.pix ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-surface/70 px-2.5 py-1 font-mono text-xs font-bold text-accent-strong">
                  txid: {order.pix.txid}
                </span>
                <button
                  type="button"
                  onClick={() => void copyPix()}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-lg bg-surface/70 px-2.5 text-xs font-bold text-accent-strong hover:bg-surface"
                >
                  <Copy className="size-3.5" /> Copiar código PIX
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Cliente e entrega */}
        <section className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold tracking-wider text-fg-soft uppercase">Cliente</p>
              <p className="mt-0.5 font-display text-lg leading-tight font-semibold text-heading">{order.customerName}</p>
              <p className="mt-0.5 text-sm text-fg-soft">{formatPhone(order.customerPhone)}</p>
            </div>
            <div className="flex gap-2">
              <a
                href={`tel:+55${order.customerPhone}`}
                className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-bold text-brand-fg transition-colors hover:bg-primary-soft"
              >
                <Phone className="size-3.5" /> Ligar
              </a>
              <a
                href={whatsappLink(order.customerPhone, contactMessage)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-leaf-500 px-3 text-xs font-bold text-white transition-colors hover:bg-leaf-600"
              >
                <MessageCircle className="size-3.5" /> WhatsApp
              </a>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-surface-2 px-3.5 py-3 text-sm">
            <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary-soft text-brand-fg">
              {isDelivery ? <Bike className="size-4" /> : <Store className="size-4" />}
            </span>
            <div className="min-w-0 leading-relaxed">
              <p className="font-bold text-heading">{isDelivery ? "Entrega" : "Retirada na loja"}</p>
              {isDelivery && order.address ? (
                <>
                  <p className="text-fg-soft">
                    {order.address.street}, {order.address.number}
                    {order.address.complement ? ` — ${order.address.complement}` : ""}
                  </p>
                  <p className="text-fg-soft">
                    {order.address.neighborhoodName} • {order.address.city}/{order.address.state} • CEP {order.address.cep}
                  </p>
                  {order.address.reference ? (
                    <p className="flex items-start gap-1 text-xs text-fg-soft">
                      <MapPin className="mt-0.5 size-3.5 shrink-0" /> {order.address.reference}
                    </p>
                  ) : null}
                  {order.zoneName ? (
                    <p className="mt-1 text-xs font-semibold text-accent">
                      Região: {order.zoneName} • taxa {order.deliveryFeeCents === 0 ? "grátis" : formatBRL(order.deliveryFeeCents)}
                    </p>
                  ) : null}
                </>
              ) : (
                <p className="text-fg-soft">{bootstrap.settings.delivery.pickupAddress}</p>
              )}
            </div>
          </div>
        </section>

        {/* Itens */}
        <section className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-heading">Itens ({itemCount})</h3>
            <button
              type="button"
              onClick={() => {
                printComanda(order, bootstrap.settings);
              }}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-primary-soft px-3.5 text-xs font-bold text-brand-fg transition-colors hover:bg-primary-soft-hover"
            >
              <Printer className="size-3.5" /> Imprimir comanda
            </button>
          </div>
          <ul className="mt-3 divide-y divide-line">
            {order.items.map((item, index) => (
              <li key={item.id ?? index} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-bold text-heading">
                    <span className="text-accent">{item.quantity}×</span> {item.name}
                  </p>
                  <p className="shrink-0 text-sm font-bold text-heading">{formatBRL(item.lineTotalCents)}</p>
                </div>
                <p className="mt-0.5 text-xs text-fg-soft">
                  {formatBRL(item.unitPriceCents)} por unidade
                </p>
                {item.options.length > 0 ? (
                  <ul className="mt-1.5 space-y-1">
                    {item.options.map((option, optionIndex) => (
                      <li key={optionIndex} className="flex items-center justify-between gap-2 text-xs">
                        <span className={option.priceCents === 0 ? "font-semibold text-success" : "text-fg-soft"}>
                          {option.priceCents === 0 ? "✓ " : "+ "}
                          {option.name}
                        </span>
                        <span className={cn("font-semibold", option.priceCents === 0 ? "text-success" : "text-fg-soft")}>
                          {option.priceCents === 0 ? formatBRL(0) : `+ ${formatBRL(option.priceCents)}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {item.notes ? (
                  <p className="mt-1.5 rounded-lg bg-accent-soft/70 px-2.5 py-1.5 text-xs font-semibold text-accent-strong">Obs.: {item.notes}</p>
                ) : null}
              </li>
            ))}
          </ul>

          <div className="mt-3 space-y-1.5 border-t border-dashed border-line pt-3 text-sm">
            <div className="flex justify-between text-fg-soft">
              <span>Subtotal</span>
              <span className="font-semibold text-fg">{formatBRL(order.subtotalCents)}</span>
            </div>
            <div className="flex justify-between text-fg-soft">
              <span>Taxa de entrega</span>
              <span className="font-semibold text-fg">{isDelivery ? (order.deliveryFeeCents === 0 ? "Grátis" : formatBRL(order.deliveryFeeCents)) : "Retirada"}</span>
            </div>
            <div className="flex items-baseline justify-between border-t border-line pt-2">
              <span className="font-bold text-heading">Total</span>
              <span className="font-display text-xl font-semibold text-heading">{formatBRL(order.totalCents)}</span>
            </div>
          </div>
        </section>

        {/* Pagamento */}
        <section className="rounded-2xl border border-line bg-surface p-4">
          <h3 className="font-display text-lg font-semibold text-heading">Pagamento</h3>
          <div className="mt-2 flex items-start gap-2.5 text-sm">
            <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary-soft text-brand-fg">
              {order.paymentMethod === "pix" ? <QrCode className="size-4" /> : order.paymentMethod === "cash" ? <Banknote className="size-4" /> : <CreditCard className="size-4" />}
            </span>
            <div className="leading-relaxed">
              <p className="font-bold text-heading">{paymentMethodLabel(order.paymentMethod, order.cardType, order.fulfillment)}</p>
              <p className="text-xs text-fg-soft">
                {order.paymentStatus === "paid"
                  ? `Recebido${order.paidAt ? ` em ${formatDateTime(order.paidAt)}` : ""}.`
                  : order.paymentMethod === "pix"
                    ? order.status === "payment_review"
                      ? "Aguardando sua conferência no app do banco."
                      : "Aguardando o cliente realizar o PIX."
                    : order.paymentMethod === "cash"
                      ? `A receber em dinheiro ${isDelivery ? "na entrega" : "na retirada"}.${
                          order.changeForCents ? ` Troco para ${formatBRL(order.changeForCents)} (levar ${formatBRL(order.changeForCents - order.totalCents)}).` : " Sem troco."
                        }`
                      : `A receber no cartão de ${order.cardType === "credit" ? "crédito" : "débito"} ${isDelivery ? "na entrega" : "na retirada"}.`}
              </p>
            </div>
          </div>
          {order.notes ? (
            <div className="mt-3 rounded-xl bg-accent-soft/70 px-3.5 py-2.5 text-sm text-accent-strong">
              <p className="text-[11px] font-bold tracking-wider uppercase">Observação do pedido</p>
              <p className="mt-0.5 leading-relaxed">{order.notes}</p>
            </div>
          ) : null}
        </section>

        {/* Histórico */}
        <section className="rounded-2xl border border-line bg-surface p-4">
          <h3 className="font-display text-lg font-semibold text-heading">Histórico</h3>
          <ol className="mt-3 space-y-3">
            {[...order.history].reverse().map((entry, index) => (
              <li key={`${entry.createdAt}-${index}`} className="flex gap-2.5">
                <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", index === 0 ? "bg-gold-500" : "bg-primary-soft-hover")} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <p className={cn("text-xs font-bold", index === 0 ? "text-heading" : "text-fg-soft")}>
                      {STATUS_META[entry.status].label}
                    </p>
                    <span className="text-[11px] text-fg-soft">{formatDateTime(entry.createdAt)}</span>
                  </div>
                  {entry.note ? <p className="text-xs leading-relaxed text-fg-soft">{entry.note}</p> : null}
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {/* Ações */}
      <div className="shrink-0 space-y-2.5 border-t border-line bg-surface px-5 py-4 safe-bottom sm:px-6">
        {isFinal ? (
          <p className="flex items-center gap-2 text-sm text-fg-soft">
            {order.status === "cancelled" ? <XCircle className="size-4 text-danger" /> : <CheckCircle2 className="size-4 text-success" />}
            {order.status === "cancelled"
              ? "Pedido cancelado. Nenhuma ação disponível."
              : `Pedido finalizado (${STATUS_META[order.status].label.toLowerCase()}).`}
          </p>
        ) : cancelOpen ? (
          <div className="space-y-2.5">
            <label htmlFor="cancel-reason" className="block text-sm font-bold text-danger">
              Motivo do cancelamento <span className="font-normal text-fg-soft">(aparece para o cliente)</span>
            </label>
            <Textarea
              id="cancel-reason"
              rows={2}
              maxLength={240}
              value={cancelReason}
              onChange={(event) => setCancelReason(event.target.value)}
              placeholder="Ex.: acabou o estoque de costela, não conseguimos entregar no endereço..."
              autoFocus
            />
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => setCancelOpen(false)} disabled={busy}>
                Voltar
              </Button>
              <Button
                variant="danger"
                className="flex-1"
                loading={busy}
                disabled={cancelReason.trim().length < 3}
                onClick={() => changeStatus("cancelled", cancelReason.trim(), "Pedido cancelado.")}
              >
                Confirmar cancelamento
              </Button>
            </div>
          </div>
        ) : (
          <>
            {awaitingPix ? (
              <div className="grid gap-2 sm:grid-cols-2">
                <Button variant="success" size="lg" loading={busy} onClick={() => changePayment("confirm")}>
                  <CheckCircle2 className="size-5" /> Confirmar pagamento PIX
                </Button>
                {order.status === "payment_review" ? (
                  <Button variant="outline" size="lg" loading={busy} onClick={() => changePayment("reject")}>
                    Não localizei o pagamento
                  </Button>
                ) : null}
              </div>
            ) : (
              <>
                {nextAction ? (
                  <Button
                    size="lg"
                    className="w-full"
                    loading={busy}
                    onClick={() =>
                      changeStatus(
                        nextAction.status,
                        "",
                        nextAction.status === "preparing"
                          ? "Preparo iniciado!"
                          : nextAction.status === "out_for_delivery"
                            ? "Pedido marcado como saiu para entrega."
                            : nextAction.status === "ready_for_pickup"
                              ? "Pedido pronto para retirada."
                              : nextAction.status === "delivered"
                                ? "Pedido entregue!"
                                : "Pedido retirado!",
                      )
                    }
                  >
                    {nextAction.status === "preparing" ? <ChefHat className="size-5" /> : null}
                    {nextAction.status === "out_for_delivery" ? <Bike className="size-5" /> : null}
                    {nextAction.status === "ready_for_pickup" ? <Store className="size-5" /> : null}
                    {nextAction.status === "delivered" || nextAction.status === "picked_up" ? <PackageCheck className="size-5" /> : null}
                    {workflowActionLabel}
                  </Button>
                ) : null}
                {pendingOfflinePayment ? (
                  <Button variant="soft" className="w-full" loading={busy} onClick={() => changePayment("confirm")}>
                    <Banknote className="size-4" /> {order.paymentMethod === "cash" ? "Confirmar recebimento em dinheiro" : "Confirmar recebimento no cartão"}
                  </Button>
                ) : null}
                {nextAction && (nextAction.status === "delivered" || nextAction.status === "picked_up") && pendingOfflinePayment ? (
                  <p className="text-center text-[11px] leading-relaxed text-fg-soft">
                    Ao concluir, o pagamento em {order.paymentMethod === "cash" ? "dinheiro" : "cartão"} também será marcado como recebido.
                  </p>
                ) : null}
              </>
            )}
            <button
              type="button"
              onClick={() => setCancelOpen(true)}
              disabled={busy}
              className="mx-auto flex min-h-11 cursor-pointer items-center justify-center px-3 text-xs font-bold text-danger transition-colors hover:text-danger disabled:opacity-50"
            >
              Cancelar pedido
            </button>
          </>
        )}
      </div>
    </>
  );
}

export function OrderDrawer({ orderId, onClose }: { orderId: number | null; onClose: () => void }) {
  useFocusReturn(orderId !== null);
  return (
    <Dialog.Root open={orderId !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <Dialog.Portal>
        {orderId !== null ? (
          <>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-wine-950/55 backdrop-blur-[2px] data-[state=open]:animate-fade-in" />
            <Dialog.Content
              aria-describedby={undefined}
              className="fixed inset-y-0 right-0 z-50 flex w-full max-w-full flex-col bg-surface shadow-2xl outline-none data-[state=open]:animate-[slide-in-right_0.28s_cubic-bezier(0.22,1,0.36,1)] sm:max-w-xl"
            >
              <OrderBody key={orderId} orderId={orderId} />
            </Dialog.Content>
          </>
        ) : null}
      </Dialog.Portal>
    </Dialog.Root>
  );
}
