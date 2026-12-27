import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Banknote,
  Bike,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Copy,
  CreditCard,
  MapPin,
  MessageCircle,
  PackageCheck,
  QrCode,
  RefreshCw,
  Store,
  XCircle,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import type { OrderDto, OrderStatus } from "../../shared/types";
import { StoreHeader } from "../components/StoreHeader";
import { Button, ErrorState, PageLoader, SkipLink, Spinner } from "../components/ui";
import { ApiError, getOrder, markPixPaid } from "../lib/api";
import {
  cn,
  formatBRL,
  formatDateTime,
  formatPhone,
  formatTime,
  paymentMethodLabel,
  STATUS_META,
  whatsappLink,
} from "../lib/format";
import { useStore } from "../lib/store";
import { usePageTitle } from "../lib/use-page-title";

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // tenta o fallback abaixo
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

const ACTIVE_STATUSES: OrderStatus[] = ["awaiting_payment", "payment_review", "received", "preparing", "out_for_delivery", "ready_for_pickup"];

interface Step {
  status: OrderStatus;
  label: string;
  icon: typeof Clock;
}

function buildSteps(order: OrderDto): Step[] {
  const steps: Step[] = [];
  if (order.paymentMethod === "pix") {
    steps.push({ status: "awaiting_payment", label: "PIX gerado", icon: QrCode });
    steps.push({ status: "payment_review", label: "Pagamento avisado", icon: Check });
  }
  steps.push({ status: "received", label: "Pedido confirmado", icon: CheckCircle2 });
  steps.push({ status: "preparing", label: "Em preparo", icon: ChefHat });
  if (order.fulfillment === "delivery") {
    steps.push({ status: "out_for_delivery", label: "Saiu para entrega", icon: Bike });
    steps.push({ status: "delivered", label: "Entregue", icon: PackageCheck });
  } else {
    steps.push({ status: "ready_for_pickup", label: "Pronto para retirada", icon: Store });
    steps.push({ status: "picked_up", label: "Retirado", icon: PackageCheck });
  }
  return steps;
}

function stepIndexFor(order: OrderDto, steps: Step[]): number {
  const direct = steps.findIndex((step) => step.status === order.status);
  if (direct >= 0) return direct;
  // PIX ainda não confirmado e sem aviso do cliente: o primeiro passo já está "concluído".
  if (order.status === "awaiting_payment") return 0;
  return -1;
}

function StatusTimeline({ order, steps, currentIndex }: { order: OrderDto; steps: Step[]; currentIndex: number }) {
  const cancelled = order.status === "cancelled";
  return (
    <ol className="space-y-0">
      {steps.map((step, index) => {
        const done = !cancelled && index <= currentIndex;
        const current = !cancelled && index === currentIndex;
        const Icon = step.icon;
        return (
          <li key={step.status} className="flex gap-3.5" aria-current={current ? "step" : undefined}>
            <div className="flex flex-col items-center" aria-hidden>
              <span
                className={cn(
                  "grid size-9 shrink-0 place-items-center rounded-full border-2 transition-colors",
                  done ? "border-primary bg-primary text-gold-300" : "border-line bg-surface text-fg-soft",
                  current && "ring-4 ring-gold-400/30",
                )}
              >
                <Icon className="size-4.5" />
              </span>
              {index < steps.length - 1 ? (
                <span className={cn("my-1 w-0.5 flex-1 rounded-full", done && index < currentIndex ? "bg-primary" : "bg-primary-soft")} style={{ minHeight: 22 }} />
              ) : null}
            </div>
            <div className={cn("pb-5", index === steps.length - 1 && "pb-0")}>
              <p className={cn("text-sm font-bold", done ? "text-heading" : "text-fg-soft")}>
                {step.label}
                {current ? <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent-strong">agora</span> : null}
              </p>
              {current ? <p className="mt-0.5 text-xs leading-relaxed text-fg-soft">{STATUS_META[step.status].description}</p> : null}
            </div>
          </li>
        );
      })}
      {cancelled ? (
        <li className="flex gap-3.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-full border-2 border-danger bg-danger-soft text-danger">
            <XCircle className="size-4.5" />
          </span>
          <div>
            <p className="text-sm font-bold text-danger">Pedido cancelado</p>
            <p className="mt-0.5 text-xs leading-relaxed text-fg-soft">{order.history[order.history.length - 1]?.note}</p>
          </div>
        </li>
      ) : null}
    </ol>
  );
}

function PixPanel({ order, onNotify, notifying }: { order: OrderDto; onNotify: () => void; notifying: boolean }) {
  if (!order.pix) return null;
  const reviewing = order.status === "payment_review";

  async function copyPayload() {
    if (!order.pix) return;
    const ok = await copyText(order.pix.payload);
    if (ok) toast.success("Código PIX copiado!", { description: "Cole no seu app de banco em “PIX Copia e Cola”." });
    else toast.error("Não foi possível copiar automaticamente. Selecione o código manualmente.");
  }

  return (
    <section className="overflow-hidden rounded-3xl border-2 border-gold-400/70 bg-surface shadow-[var(--shadow-soft)]">
      <div className="pattern-wine px-5 py-4 text-cream-50 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-gold-500 text-wine-900">
            <QrCode className="size-5" />
          </span>
          <div>
            <h2 className="font-display text-xl leading-tight font-semibold">Pague com PIX para liberar seu pedido</h2>
            <p className="text-xs text-cream-100/75">Valor exato de {formatBRL(order.pix.amountCents)} • confirmação pela loja</p>
          </div>
        </div>
      </div>

      <div className="grid gap-6 px-5 py-6 sm:grid-cols-[auto_1fr] sm:px-6">
        <div className="mx-auto w-fit rounded-2xl border border-line bg-surface p-3 shadow-sm">
          <img src={order.pix.qrCodeDataUrl} alt="QR Code para pagamento via PIX" className="size-48 sm:size-52" />
        </div>

        <div className="min-w-0">
          <p className="text-sm font-bold text-heading">1. Abra o app do seu banco e escolha pagar com PIX</p>
          <p className="mt-1 text-xs leading-relaxed text-fg-soft">
            Escaneie o QR Code ou use o PIX Copia e Cola. Confira os dados antes de confirmar:
          </p>

          <dl className="mt-3 space-y-1.5 rounded-2xl bg-surface-2 px-4 py-3 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-fg-soft">Recebedor</dt>
              <dd className="text-right font-bold text-heading">{order.pix.beneficiary}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-fg-soft">Valor</dt>
              <dd className="font-bold text-heading">{formatBRL(order.pix.amountCents)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-fg-soft">Identificador</dt>
              <dd className="font-mono text-xs font-bold text-heading">{order.pix.txid}</dd>
            </div>
          </dl>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <Button variant="outline" onClick={() => void copyPayload()} className="flex-1">
              <Copy className="size-4" /> Copiar código PIX
            </Button>
          </div>
          <details className="mt-2">
            <summary className="inline-flex min-h-11 cursor-pointer items-center text-xs font-semibold text-fg-soft hover:text-brand-fg">
              Ver código copia-e-cola completo
            </summary>
            <code className="mt-2 block max-h-28 overflow-y-auto rounded-xl bg-wine-950/95 p-3 text-[11px] leading-relaxed break-all text-cream-100">
              {order.pix.payload}
            </code>
          </details>

          <div className="mt-5 border-t border-dashed border-line pt-4">
            <p className="text-sm font-bold text-heading">2. Já pagou? Avise a loja</p>
            <p className="mt-1 text-xs leading-relaxed text-fg-soft">
              A confirmação é feita manualmente pela loja no app do banco (Mercado Pago). Seu pedido só entra na cozinha depois disso —
              esta página atualiza sozinha quando o pagamento for confirmado.
            </p>
            <Button
              variant={reviewing ? "soft" : "success"}
              size="lg"
              className="mt-3 w-full"
              onClick={onNotify}
              disabled={reviewing || notifying}
              loading={notifying}
            >
              {reviewing ? (
                <>
                  <Spinner className="size-4 text-brand-fg" /> Pagamento em conferência pela loja
                </>
              ) : (
                <>
                  <CheckCircle2 className="size-5" /> Já fiz o pagamento
                </>
              )}
            </Button>
            {reviewing ? (
              <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-warning-soft px-3 py-2 text-xs leading-relaxed font-semibold text-warning">
                <Clock className="mt-0.5 size-3.5 shrink-0" />
                Recebemos seu aviso! Estamos conferindo o PIX no app do banco. Você não precisa fazer mais nada agora.
              </p>
            ) : (
              <p className="mt-2 text-[11px] leading-relaxed text-fg-soft">
                Ao tocar no botão, apenas avisamos a loja. O pagamento será confirmado por uma pessoa da equipe.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function PaymentInfo({ order }: { order: OrderDto }) {
  if (order.paymentMethod === "pix") {
    if (order.paymentStatus === "paid") {
      return (
        <div className="flex items-start gap-3 rounded-2xl border border-success-line bg-success-soft px-4 py-3 text-sm text-success">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
          <p>
            <strong className="block font-bold">Pagamento PIX confirmado pela loja</strong>
            {order.paidAt ? `Confirmado em ${formatDateTime(order.paidAt)}.` : ""}
          </p>
        </div>
      );
    }
    return null;
  }

  const Icon = order.paymentMethod === "cash" ? Banknote : CreditCard;
  const paid = order.paymentStatus === "paid";
  const place = order.fulfillment === "delivery" ? "na entrega" : "na retirada";
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-gold-400/40 bg-accent-soft/60 px-4 py-3.5 text-sm text-accent-strong">
      <Icon className="mt-0.5 size-5 shrink-0" />
      <div>
        <p className="font-bold text-heading">
          {paymentMethodLabel(order.paymentMethod, order.cardType, order.fulfillment)} • {paid ? "pago" : `pagar ${place}`}
        </p>
        {order.paymentMethod === "cash" ? (
          order.changeForCents ? (
            <p className="mt-1 text-xs leading-relaxed text-fg-soft">
              Você pediu troco para {formatBRL(order.changeForCents)}. Leve o pagamento e receba {formatBRL(order.changeForCents - order.totalCents)} de
              volta — ou pague o valor exato de {formatBRL(order.totalCents)}.
            </p>
          ) : (
            <p className="mt-1 text-xs leading-relaxed text-fg-soft">
              Sem troco: leve o valor exato de {formatBRL(order.totalCents)}, por favor.
            </p>
          )
        ) : (
          <p className="mt-1 text-xs leading-relaxed text-fg-soft">
            Pague com cartão de {order.cardType === "credit" ? "crédito" : "débito"} na maquininha no momento da {order.fulfillment === "delivery" ? "entrega" : "retirada"}.
          </p>
        )}
      </div>
    </div>
  );
}

export function OrderPage() {
  const { token = "" } = useParams();
  const queryClient = useQueryClient();
  const { data: store } = useStore();

  const orderQuery = useQuery({
    queryKey: ["order", token],
    queryFn: ({ signal }) => getOrder(token, signal),
    enabled: token.length > 0,
    refetchInterval: (query) => {
      const current = query.state.data;
      if (!current) return false;
      return ACTIVE_STATUSES.includes(current.status) ? 7000 : false;
    },
    retry: (failureCount, error) => {
      if (error instanceof ApiError && (error.status === 404 || error.status === 400)) return false;
      return failureCount < 2;
    },
  });

  const notifyMutation = useMutation({
    mutationFn: () => markPixPaid(token),
    onSuccess: (updated) => {
      queryClient.setQueryData(["order", token], updated);
      toast.success("Aviso enviado para a loja!", { description: "Agora é só aguardar a conferência do PIX. Esta página atualiza sozinha." });
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível enviar o aviso. Tente novamente.");
      void orderQuery.refetch();
    },
  });

  usePageTitle(orderQuery.data ? `Pedido ${orderQuery.data.code} — Maria's Gourmet` : "Acompanhar pedido — Maria's Gourmet");

  if (orderQuery.isLoading) return <PageLoader label="Carregando seu pedido..." />;
  if (orderQuery.isError || !orderQuery.data) {
    const notFound = orderQuery.error instanceof ApiError && orderQuery.error.status === 404;
    return (
      <div className="min-h-dvh bg-page">
        <SkipLink />
        <StoreHeader state={store?.state} showCart={false} backTo="/" backLabel="Início" />
        <main id="conteudo" tabIndex={-1} className="focus:outline-none">
          <ErrorState
            titleAs="h1"
            title={notFound ? "Pedido não encontrado" : "Não conseguimos carregar o pedido"}
            message={
              notFound
                ? "Confira se o link está completo. Se precisar de ajuda, fale com a loja informando o código do pedido."
                : "Pode ser uma oscilação na conexão. Tente atualizar a página em instantes."
            }
            onRetry={notFound ? undefined : () => void orderQuery.refetch()}
          />
          <div className="flex justify-center pb-10">
            <Link to="/cardapio" className="inline-flex min-h-11 items-center text-sm font-bold text-brand-fg hover:text-accent">
              Ir para o cardápio
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const order = orderQuery.data;
  const meta = STATUS_META[order.status];
  const steps = buildSteps(order);
  const currentIndex = stepIndexFor(order, steps);
  const active = ACTIVE_STATUSES.includes(order.status);
  const place = order.fulfillment === "delivery" ? "Entrega" : "Retirada";
  const storePhone = store?.settings.store.whatsapp ?? "";
  const storeName = store?.settings.store.name ?? "Maria's Gourmet";

  async function copyOrderLink() {
    const ok = await copyText(window.location.href);
    if (ok) toast.success("Link do pedido copiado!", { description: "Guarde para acompanhar o status quando quiser." });
    else toast.error("Não foi possível copiar o link.");
  }

  return (
    <div className="min-h-dvh bg-page">
      <SkipLink />
      <StoreHeader state={store?.state} showCart={false} backTo="/" backLabel="Início" />

      <main id="conteudo" tabIndex={-1} className="mx-auto max-w-3xl space-y-5 px-4 py-6 focus:outline-none sm:px-6 sm:py-9">
        {/* Cabeçalho do pedido */}
        <section className="rounded-3xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold tracking-[0.2em] text-accent uppercase">Pedido {order.code}</p>
              <h1 className="mt-1 font-display text-2xl leading-tight font-semibold text-heading sm:text-3xl">
                {order.status === "awaiting_payment"
                  ? "Falta só o pagamento do PIX"
                  : order.status === "payment_review"
                    ? "Recebemos seu aviso de pagamento"
                    : order.status === "cancelled"
                      ? "Pedido cancelado"
                      : meta.description}
              </h1>
              <p className="mt-1.5 text-sm text-fg-soft">
                Feito em {formatDateTime(order.createdAt)} • {place} • {paymentMethodLabel(order.paymentMethod, order.cardType, order.fulfillment)}
              </p>
            </div>
            <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ring-1 ring-inset", meta.tone)}>
              <span className="size-1.5 rounded-full bg-current" />
              {meta.label}
            </span>
          </div>

          {active ? (
            <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-surface-2 px-3.5 py-2.5 text-xs text-fg-soft">
              <span className="flex items-center gap-2">
                <RefreshCw className="size-3.5" /> Esta página atualiza automaticamente a cada poucos segundos.
              </span>
              {orderQuery.isFetching ? <Spinner className="size-4" /> : null}
            </div>
          ) : null}

          {order.status === "cancelled" ? (
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-danger-line bg-danger-soft px-4 py-3 text-sm text-danger">
              <XCircle className="mt-0.5 size-4.5 shrink-0" />
              <p>Este pedido foi cancelado. Se você já pagou via PIX, fale com a loja para combinar a devolução.</p>
            </div>
          ) : null}
        </section>

        {/* PIX */}
        {order.pix ? <PixPanel order={order} onNotify={() => notifyMutation.mutate()} notifying={notifyMutation.isPending} /> : null}

        <PaymentInfo order={order} />

        {/* Timeline */}
        {order.status !== "awaiting_payment" && order.status !== "payment_review" ? (
          <section className="rounded-3xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <h2 className="font-display text-xl font-semibold text-heading">Acompanhe seu pedido</h2>
            <div className="mt-5">
              <StatusTimeline order={order} steps={steps} currentIndex={currentIndex} />
            </div>
          </section>
        ) : (
          <section className="rounded-3xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <h2 className="font-display text-xl font-semibold text-heading">Próximas etapas</h2>
            <div className="mt-5">
              <StatusTimeline order={order} steps={steps} currentIndex={currentIndex} />
            </div>
          </section>
        )}

        {/* Itens */}
        <section className="rounded-3xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
          <h2 className="font-display text-xl font-semibold text-heading">Itens do pedido</h2>
          <ul className="mt-4 divide-y divide-line">
            {order.items.map((item, index) => (
              <li key={item.id ?? index} className="flex gap-3.5 py-3.5 first:pt-0 last:pb-0">
                <div className="size-16 shrink-0 overflow-hidden rounded-xl bg-surface-3">
                  {item.imageUrl ? <img src={item.imageUrl} alt="" className="size-full object-cover" loading="lazy" /> : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-heading">
                    <span className="text-accent">{item.quantity}×</span> {item.name}
                  </p>
                  {item.options.length > 0 ? (
                    <ul className="mt-1 space-y-0.5">
                      {item.options.map((option, optionIndex) => (
                        <li key={optionIndex} className="flex items-center justify-between gap-2 text-xs text-fg-soft">
                          <span>{option.name}</span>
                          <span className="font-semibold">{option.priceCents === 0 ? "Grátis" : `+ ${formatBRL(option.priceCents)}`}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {item.notes ? <p className="mt-1 text-xs text-fg-soft italic">Obs.: {item.notes}</p> : null}
                </div>
                <p className="shrink-0 text-sm font-bold text-heading">{formatBRL(item.lineTotalCents)}</p>
              </li>
            ))}
          </ul>

          <div className="mt-4 space-y-2 border-t border-dashed border-line pt-4 text-sm">
            <div className="flex justify-between text-fg-soft">
              <span>Subtotal</span>
              <span className="font-semibold text-fg">{formatBRL(order.subtotalCents)}</span>
            </div>
            <div className="flex justify-between text-fg-soft">
              <span>Taxa de entrega</span>
              <span className="font-semibold text-fg">
                {order.fulfillment === "pickup" ? "Retirada" : order.deliveryFeeCents === 0 ? "Grátis" : formatBRL(order.deliveryFeeCents)}
              </span>
            </div>
            <div className="flex items-baseline justify-between border-t border-line pt-3">
              <span className="font-bold text-heading">Total</span>
              <span className="font-display text-2xl font-semibold text-heading">{formatBRL(order.totalCents)}</span>
            </div>
          </div>

          {order.notes ? (
            <p className="mt-4 rounded-2xl bg-surface-2 px-4 py-3 text-sm text-fg-soft">
              <strong className="font-bold text-heading">Observação do pedido:</strong> {order.notes}
            </p>
          ) : null}
        </section>

        {/* Entrega / retirada */}
        <section className="rounded-3xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
          <h2 className="font-display text-xl font-semibold text-heading">
            {order.fulfillment === "delivery" ? "Endereço de entrega" : "Retirada"}
          </h2>
          <div className="mt-3 flex items-start gap-3 text-sm">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-brand-fg">
              {order.fulfillment === "delivery" ? <MapPin className="size-5" /> : <Store className="size-5" />}
            </span>
            <div className="min-w-0 leading-relaxed">
              {order.fulfillment === "delivery" && order.address ? (
                <>
                  <p className="font-bold text-heading">
                    {order.address.street}, {order.address.number}
                    {order.address.complement ? ` — ${order.address.complement}` : ""}
                  </p>
                  <p className="text-fg-soft">
                    {order.address.neighborhoodName} • {order.address.city}/{order.address.state} • CEP {order.address.cep}
                  </p>
                  {order.address.reference ? <p className="text-fg-soft">Referência: {order.address.reference}</p> : null}
                  {order.zoneName ? <p className="mt-1 text-xs font-semibold text-accent">Região: {order.zoneName}</p> : null}
                </>
              ) : (
                <>
                  <p className="font-bold text-heading">{store?.settings.delivery.pickupAddress ?? "Piabetá, Magé/RJ"}</p>
                  <p className="text-fg-soft">
                    {store?.settings.delivery.pickupInstructions || "A loja confirma o endereço exato da retirada pelo WhatsApp."}
                  </p>
                </>
              )}
              <p className="mt-2 text-xs text-fg-soft">
                Cliente: <strong className="font-semibold text-fg">{order.customerName}</strong> • {formatPhone(order.customerPhone)}
              </p>
            </div>
          </div>
        </section>

        {/* Histórico */}
        <section className="rounded-3xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
          <h2 className="font-display text-xl font-semibold text-heading">Histórico</h2>
          <ol className="mt-4 space-y-3.5">
            {[...order.history].reverse().map((entry, index) => (
              <li key={`${entry.createdAt}-${index}`} className="flex gap-3">
                <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", index === 0 ? "bg-gold-500 ring-4 ring-gold-400/25" : "bg-primary-soft-hover")} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <p className={cn("text-sm font-bold", index === 0 ? "text-heading" : "text-fg-soft")}>
                      {STATUS_META[entry.status].label}
                    </p>
                    <span className="text-xs text-fg-soft">
                      {formatDateTime(entry.createdAt)}
                    </span>
                  </div>
                  {entry.note ? <p className="mt-0.5 text-xs leading-relaxed text-fg-soft">{entry.note}</p> : null}
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-[11px] text-fg-soft">Última atualização às {formatTime(order.updatedAt)}.</p>
        </section>

        {/* Ajuda */}
        <section className="flex flex-col gap-4 rounded-3xl border border-line bg-surface-2 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <p className="font-display text-lg font-semibold text-heading">Precisa de ajuda com o pedido?</p>
            <p className="mt-0.5 text-sm text-fg-soft">Guarde o código {order.code} e este link para acompanhar tudo.</p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="outline" onClick={() => void copyOrderLink()}>
              <Copy className="size-4" /> Copiar link
            </Button>
            {storePhone ? (
              <a
                href={whatsappLink(storePhone, `Olá! Preciso de ajuda com o meu pedido ${order.code} (${storeName}).`)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-leaf-500 px-5 text-sm font-bold text-white transition-colors hover:bg-leaf-600"
              >
                <MessageCircle className="size-4" /> Falar com a loja
              </a>
            ) : null}
          </div>
        </section>

        <div className="flex flex-col items-center gap-2 pt-2 pb-6 text-center">
          <Link to="/cardapio" className="inline-flex min-h-11 items-center text-sm font-bold text-brand-fg hover:text-accent">
            Pedir mais alguma coisa
          </Link>
          <p className="text-xs text-fg-soft">{storeName} • Piabetá, Magé/RJ</p>
        </div>
      </main>
    </div>
  );
}
