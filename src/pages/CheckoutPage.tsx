import { zodResolver } from "@hookform/resolvers/zod";
import {
  Banknote,
  Bike,
  Check,
  Clock,
  CreditCard,
  Loader2,
  MapPin,
  QrCode,
  ShoppingBag,
  Store,
  UtensilsCrossed,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { z } from "zod";
import type { CreateOrderPayload, PaymentMethod, PublicStoreResponse } from "../../shared/types";
import { StoreHeader } from "../components/StoreHeader";
import { Button, ErrorState, Field, Input, PageLoader, Select, SkipLink, Textarea } from "../components/ui";
import { ApiError, createOrder } from "../lib/api";
import { useCart } from "../lib/cart";
import { cn, formatBRL, formatCep, formatPhone, onlyDigits, parseCurrencyToCents } from "../lib/format";
import { useStore } from "../lib/store";
import { usePageTitle } from "../lib/use-page-title";

const CUSTOMER_STORAGE_KEY = "mg_customer_v1";

const checkoutSchema = z
  .object({
    fulfillment: z.enum(["delivery", "pickup"]),
    name: z.string().trim().min(2, "Informe seu nome completo.").max(90, "Nome muito longo."),
    phone: z
      .string()
      .refine((value) => {
        const digits = onlyDigits(value);
        return digits.length >= 10 && digits.length <= 11;
      }, "Informe um WhatsApp com DDD."),
    cep: z.string(),
    street: z.string(),
    number: z.string(),
    complement: z.string(),
    neighborhoodName: z.string(),
    city: z.string(),
    state: z.string(),
    reference: z.string(),
    zoneId: z.string(),
    paymentMethod: z.enum(["pix", "cash", "card"]),
    cardType: z.enum(["", "debit", "credit"]),
    needsChange: z.boolean(),
    changeFor: z.string(),
    notes: z.string().max(400, "Observação muito longa."),
  })
  .superRefine((data, ctx) => {
    if (data.fulfillment === "delivery") {
      if (onlyDigits(data.cep).length !== 8) {
        ctx.addIssue({ code: "custom", path: ["cep"], message: "Informe um CEP válido com 8 dígitos." });
      }
      if (data.street.trim().length < 2) ctx.addIssue({ code: "custom", path: ["street"], message: "Informe a rua." });
      if (!data.number.trim()) ctx.addIssue({ code: "custom", path: ["number"], message: "Informe o número." });
      if (data.neighborhoodName.trim().length < 2)
        ctx.addIssue({ code: "custom", path: ["neighborhoodName"], message: "Informe o bairro." });
      if (data.city.trim().length < 2) ctx.addIssue({ code: "custom", path: ["city"], message: "Informe a cidade." });
      if (data.state.trim().length !== 2) ctx.addIssue({ code: "custom", path: ["state"], message: "Informe a UF (ex.: RJ)." });
      if (!data.zoneId) ctx.addIssue({ code: "custom", path: ["zoneId"], message: "Escolha o bairro/região de entrega." });
    }
    if (data.paymentMethod === "card" && !data.cardType) {
      ctx.addIssue({ code: "custom", path: ["cardType"], message: "Escolha débito ou crédito." });
    }
    if (data.paymentMethod === "cash" && data.needsChange) {
      if (parseCurrencyToCents(data.changeFor) <= 0) {
        ctx.addIssue({ code: "custom", path: ["changeFor"], message: "Informe para quanto precisa de troco." });
      }
    }
  });

type CheckoutFormValues = z.infer<typeof checkoutSchema>;

interface SavedCustomer {
  name?: string;
  phone?: string;
  cep?: string;
  street?: string;
  number?: string;
  complement?: string;
  neighborhoodName?: string;
  city?: string;
  state?: string;
  reference?: string;
  zoneId?: string;
}

function readSavedCustomer(): SavedCustomer {
  try {
    // Dados antigos gravados em localStorage são descartados (privacidade em dispositivos compartilhados).
    window.localStorage.removeItem(CUSTOMER_STORAGE_KEY);
    const raw = window.sessionStorage.getItem(CUSTOMER_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SavedCustomer) : {};
  } catch {
    return {};
  }
}

function saveCustomer(values: CheckoutFormValues) {
  try {
    // Mantém o preenchimento apenas durante a sessão/aba atual (some ao fechar o navegador).
    const data: SavedCustomer = {
      name: values.name,
      phone: values.phone,
      cep: values.cep,
      street: values.street,
      number: values.number,
      complement: values.complement,
      neighborhoodName: values.neighborhoodName,
      city: values.city,
      state: values.state,
      zoneId: values.zoneId,
    };
    window.sessionStorage.setItem(CUSTOMER_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Sem armazenamento — sem problema.
  }
}

const PAYMENT_OPTIONS: Array<{ method: PaymentMethod; label: string; description: string; icon: typeof QrCode }> = [
  {
    method: "pix",
    label: "PIX",
    description: "Gere o QR Code na próxima tela e pague pelo app do banco. A loja confere e confirma o recebimento.",
    icon: QrCode,
  },
  {
    method: "cash",
    label: "Dinheiro",
    description: "Pague em espécie na entrega ou na retirada. Informe se precisa de troco.",
    icon: Banknote,
  },
  {
    method: "card",
    label: "Cartão",
    description: "Débito ou crédito na maquininha, na entrega ou na retirada. Não cobramos cartão online.",
    icon: CreditCard,
  },
];

function CheckoutForm({ store }: { store: PublicStoreResponse }) {
  const { settings, state, zones } = store;
  const { items, subtotalCents, clearCart } = useCart();
  const navigate = useNavigate();
  const saved = useMemo(() => readSavedCustomer(), []);

  const deliveryEnabled = settings.delivery.enabled;
  const pickupEnabled = settings.delivery.pickupEnabled;
  const availablePayments = PAYMENT_OPTIONS.filter((option) => {
    if (option.method === "pix") return settings.payments.pixEnabled;
    if (option.method === "cash") return settings.payments.cashEnabled;
    return settings.payments.cardEnabled;
  });

  const defaultFulfillment = deliveryEnabled ? "delivery" : pickupEnabled ? "pickup" : "delivery";
  const defaultPayment: PaymentMethod = (availablePayments[0]?.method ?? "pix") as PaymentMethod;
  const savedZoneId = zones.some((zone) => String(zone.id) === saved.zoneId) ? (saved.zoneId ?? "") : "";

  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      fulfillment: defaultFulfillment,
      name: saved.name ?? "",
      phone: saved.phone ?? "",
      cep: saved.cep ?? "",
      street: saved.street ?? "",
      number: saved.number ?? "",
      complement: saved.complement ?? "",
      neighborhoodName: saved.neighborhoodName ?? "",
      city: saved.city ?? settings.store.city,
      state: saved.state ?? settings.store.state,
      reference: saved.reference ?? "",
      zoneId: savedZoneId,
      paymentMethod: defaultPayment,
      cardType: "",
      needsChange: false,
      changeFor: "",
      notes: "",
    },
  });

  const fulfillment = useWatch({ control, name: "fulfillment" });
  const paymentMethod = useWatch({ control, name: "paymentMethod" });
  const cardType = useWatch({ control, name: "cardType" });
  const needsChange = useWatch({ control, name: "needsChange" });
  const zoneId = useWatch({ control, name: "zoneId" });
  const cepValue = useWatch({ control, name: "cep" });
  const changeForValue = useWatch({ control, name: "changeFor" });
  const phoneValue = useWatch({ control, name: "phone" });
  const stateValue = useWatch({ control, name: "state" });

  const [cepStatus, setCepStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [cepMessage, setCepMessage] = useState("");
  const cepLookupRef = useRef("");
  const numberInputRef = useRef<HTMLInputElement | null>(null);
  const numberField = register("number");

  const isDelivery = fulfillment === "delivery";
  const selectedZone = zones.find((zone) => String(zone.id) === zoneId) ?? null;
  const deliveryFee = isDelivery && selectedZone ? selectedZone.feeCents : 0;
  const totalCents = subtotalCents + deliveryFee;
  const minOrder = settings.delivery.minOrderCents;
  const belowMin = isDelivery && minOrder > 0 && subtotalCents < minOrder;
  const changeCents = parseCurrencyToCents(changeForValue);
  const changeInsufficient = paymentMethod === "cash" && needsChange && changeCents > 0 && changeCents < totalCents;
  const hasNoPayment = availablePayments.length === 0;
  const hasNoFulfillment = !deliveryEnabled && !pickupEnabled;

  // Garante que a forma de pagamento/entrega selecionada está habilitada.
  useEffect(() => {
    if (hasNoFulfillment) return;
    if (fulfillment === "delivery" && !deliveryEnabled) setValue("fulfillment", "pickup");
    if (fulfillment === "pickup" && !pickupEnabled) setValue("fulfillment", "delivery");
  }, [fulfillment, deliveryEnabled, pickupEnabled, hasNoFulfillment, setValue]);

  useEffect(() => {
    if (!availablePayments.some((option) => option.method === paymentMethod) && availablePayments[0]) {
      setValue("paymentMethod", availablePayments[0].method);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paymentMethod]);

  async function lookupCep(digits: string) {
    if (digits.length !== 8) {
      setCepStatus("idle");
      setCepMessage("");
      return;
    }
    if (cepLookupRef.current === digits) return;
    cepLookupRef.current = digits;
    setCepStatus("loading");
    setCepMessage("");
    try {
      const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
      if (!response.ok) throw new Error("viacep");
      const data = (await response.json()) as {
        erro?: boolean | string;
        logradouro?: string;
        bairro?: string;
        localidade?: string;
        uf?: string;
      };
      if (data.erro) {
        cepLookupRef.current = "";
        setCepStatus("error");
        setCepMessage("CEP não encontrado. Confira os números ou preencha o endereço manualmente.");
        return;
      }
      setValue("street", data.logradouro ?? "", { shouldValidate: true });
      setValue("neighborhoodName", data.bairro ?? "", { shouldValidate: true });
      setValue("city", data.localidade ?? "", { shouldValidate: true });
      setValue("state", (data.uf ?? "").toUpperCase(), { shouldValidate: true });
      setCepStatus("success");
      setCepMessage("Endereço preenchido pelo CEP. Confira e complete com o número.");
      numberInputRef.current?.focus();
    } catch {
      cepLookupRef.current = "";
      setCepStatus("error");
      setCepMessage("Não conseguimos consultar o CEP agora. Preencha o endereço manualmente.");
    }
  }

  async function onSubmit(values: CheckoutFormValues) {
    if (!items.length) {
      toast.error("Sua sacola está vazia.");
      return;
    }
    if (hasNoPayment) {
      toast.error("Nenhuma forma de pagamento está disponível no momento.");
      return;
    }
    const isPickup = values.fulfillment === "pickup";
    const changeForCents = values.paymentMethod === "cash" && values.needsChange ? parseCurrencyToCents(values.changeFor) : null;
    if (values.paymentMethod === "cash" && changeForCents !== null && changeForCents < totalCents) {
      toast.error(`O troco precisa ser de pelo menos ${formatBRL(totalCents)}.`);
      return;
    }

    const payload: CreateOrderPayload = {
      customer: { name: values.name.trim(), phone: onlyDigits(values.phone) },
      fulfillment: values.fulfillment,
      zoneId: isPickup ? null : Number(values.zoneId),
      address: isPickup
        ? null
        : {
            cep: onlyDigits(values.cep),
            street: values.street.trim(),
            number: values.number.trim(),
            complement: values.complement.trim(),
            neighborhoodName: values.neighborhoodName.trim(),
            city: values.city.trim(),
            state: values.state.trim().toUpperCase(),
            reference: values.reference.trim(),
          },
      paymentMethod: values.paymentMethod,
      changeForCents,
      cardType: values.paymentMethod === "card" ? (values.cardType as "debit" | "credit") : null,
      notes: values.notes.trim(),
      items: items.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        notes: item.notes,
        optionIds: item.optionIds,
      })),
    };

    try {
      const result = await createOrder(payload);
      saveCustomer(values);
      clearCart();
      toast.success(`Pedido ${result.code} enviado para a cozinha!`);
      navigate(`/pedido/${result.token}`, { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        toast.error(error.message);
        if (
          error.code === "PRODUCT_UNAVAILABLE" ||
          error.code === "PRODUCT_NOT_FOUND" ||
          error.code === "OPTION_UNAVAILABLE" ||
          error.code === "ZONE_UNAVAILABLE" ||
          error.code === "OPTION_REQUIRED" ||
          error.code === "OPTION_LIMIT"
        ) {
          // Deixa o cliente revisar a sacola; a mensagem já explica o que aconteceu.
          console.warn("Pedido recusado:", error.code, error.message);
        }
      } else {
        toast.error("Não foi possível finalizar o pedido. Tente novamente.");
      }
    }
  }

  if (hasNoFulfillment) {
    return (
      <main id="conteudo" tabIndex={-1} className="mx-auto max-w-lg px-5 py-16 text-center focus:outline-none">
        <h1 className="font-display text-2xl font-semibold text-heading">Pedidos temporariamente indisponíveis</h1>
        <p className="mt-2 text-sm leading-relaxed text-fg-soft">
          A loja não está aceitando entrega nem retirada neste momento. Volte em breve ou fale com a gente.
        </p>
        <Link to="/cardapio" className="mt-3 inline-flex min-h-11 items-center text-sm font-bold text-brand-fg hover:text-accent">
          Voltar ao cardápio
        </Link>
      </main>
    );
  }

  return (
    <main id="conteudo" tabIndex={-1} className="focus:outline-none">
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-8 sm:px-6 lg:grid-cols-[1fr_380px] lg:gap-10 lg:px-8 lg:py-10">
        <div className="min-w-0 space-y-6">
          <div>
            <p className="text-xs font-bold tracking-[0.22em] text-accent uppercase">Checkout</p>
            <h1 className="mt-1.5 font-display text-3xl font-semibold text-heading sm:text-4xl">Finalizar pedido</h1>
            <p className="mt-1.5 text-sm leading-relaxed text-fg-soft">
              Falta pouco! Confira seus dados e escolha como quer receber e pagar.
            </p>
          </div>

          {!state.isOpen ? (
            <div className="flex items-start gap-2.5 rounded-2xl border border-danger-line bg-danger-soft px-4 py-3 text-sm text-danger">
              <Clock className="mt-0.5 size-4 shrink-0" />
              <p>
                <strong className="font-bold">Estamos fechados agora.</strong> {state.message}. Você pode adiantar o preenchimento,
                mas o pedido só será aceito quando a loja reabrir.
              </p>
            </div>
          ) : null}

          {/* Entrega ou retirada */}
          <section className="rounded-3xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <h2 className="font-display text-xl font-semibold text-heading">Como você quer receber?</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {deliveryEnabled ? (
                <button
                  type="button"
                  onClick={() => setValue("fulfillment", "delivery", { shouldValidate: true })}
                  aria-pressed={isDelivery}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 text-left transition-all",
                    isDelivery ? "border-primary bg-primary-soft shadow-sm" : "border-line hover:border-gold-400",
                  )}
                >
                  <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", isDelivery ? "bg-primary text-gold-300" : "bg-surface-3 text-brand-fg")}>
                    <Bike className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-heading">Entrega</span>
                      {isDelivery ? <Check className="size-4 text-brand-fg" /> : null}
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-fg-soft">
                      Receba no conforto do seu lar. Taxa conforme o bairro.
                    </span>
                  </span>
                </button>
              ) : null}
              {pickupEnabled ? (
                <button
                  type="button"
                  onClick={() => setValue("fulfillment", "pickup", { shouldValidate: true })}
                  aria-pressed={!isDelivery}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 text-left transition-all",
                    !isDelivery ? "border-primary bg-primary-soft shadow-sm" : "border-line hover:border-gold-400",
                  )}
                >
                  <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", !isDelivery ? "bg-primary text-gold-300" : "bg-surface-3 text-brand-fg")}>
                    <Store className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-heading">Retirada</span>
                      {!isDelivery ? <Check className="size-4 text-brand-fg" /> : null}
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-fg-soft">
                      Sem taxa de entrega. Retire no local combinado com a loja.
                    </span>
                  </span>
                </button>
              ) : null}
            </div>
            {!isDelivery ? (
              <div className="mt-4 rounded-2xl bg-surface-2 px-4 py-3 text-sm leading-relaxed text-fg-soft">
                <p className="font-bold text-heading">Retirada: {settings.delivery.pickupAddress}</p>
                {settings.delivery.pickupInstructions ? <p className="mt-1 text-xs">{settings.delivery.pickupInstructions}</p> : null}
              </div>
            ) : null}
          </section>

          {/* Seus dados */}
          <section className="rounded-3xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <h2 className="font-display text-xl font-semibold text-heading">Seus dados</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Nome completo" htmlFor="name" error={errors.name?.message} required className="sm:col-span-2">
                <Input id="name" autoComplete="name" placeholder="Ex.: Ana Souza" {...register("name")} />
              </Field>
              <Field
                label="WhatsApp"
                htmlFor="phone"
                error={errors.phone?.message}
                hint="Usamos para falar sobre o seu pedido."
                required
                className="sm:col-span-2 sm:max-w-xs"
              >
                <Input
                  id="phone"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="(21) 99999-0000"
                  value={phoneValue}
                  onChange={(event) => setValue("phone", formatPhone(event.target.value), { shouldValidate: false })}
                />
              </Field>
            </div>
          </section>

          {/* Endereço */}
          {isDelivery ? (
            <section className="rounded-3xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
              <div className="flex items-center gap-2.5">
                <span className="grid size-9 place-items-center rounded-xl bg-primary-soft text-brand-fg">
                  <MapPin className="size-4.5" />
                </span>
                <h2 className="font-display text-xl font-semibold text-heading">Endereço de entrega</h2>
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-6">
                <Field
                  label="CEP"
                  htmlFor="cep"
                  error={errors.cep?.message}
                  required
                  className="sm:col-span-2"
                  hint={cepStatus === "loading" ? "Buscando endereço..." : undefined}
                >
                  <div className="relative">
                    <Input
                      id="cep"
                      inputMode="numeric"
                      autoComplete="postal-code"
                      placeholder="00000-000"
                      value={cepValue}
                      onChange={(event) => {
                        const formatted = formatCep(event.target.value);
                        cepLookupRef.current = "";
                        setValue("cep", formatted, { shouldValidate: true });
                        void lookupCep(onlyDigits(formatted));
                      }}
                      className={cn(cepStatus === "success" && "border-success pr-9")}
                    />
                    {cepStatus === "loading" ? (
                      <Loader2 className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-accent" />
                    ) : cepStatus === "success" ? (
                      <Check className="absolute top-1/2 right-3 size-4 -translate-y-1/2 text-success" />
                    ) : null}
                  </div>
                </Field>
                <Field label="Rua / Logradouro" htmlFor="street" error={errors.street?.message} required className="sm:col-span-4">
                  <Input id="street" autoComplete="address-line1" placeholder="Preenchido pelo CEP" {...register("street")} />
                </Field>
                <Field label="Número" htmlFor="number" error={errors.number?.message} required className="sm:col-span-2">
                  <Input
                    id="number"
                    inputMode="text"
                    placeholder="Ex.: 130"
                    {...numberField}
                    ref={(element) => {
                      numberField.ref(element);
                      numberInputRef.current = element;
                    }}
                  />
                </Field>
                <Field label="Complemento" htmlFor="complement" error={errors.complement?.message} className="sm:col-span-4">
                  <Input id="complement" placeholder="Apto, bloco, casa dos fundos (opcional)" {...register("complement")} />
                </Field>
                <Field label="Bairro" htmlFor="neighborhoodName" error={errors.neighborhoodName?.message} required className="sm:col-span-3">
                  <Input id="neighborhoodName" placeholder="Ex.: Piabetá" {...register("neighborhoodName")} />
                </Field>
                <Field label="Cidade" htmlFor="city" error={errors.city?.message} required className="sm:col-span-2">
                  <Input id="city" placeholder="Magé" {...register("city")} />
                </Field>
                <Field label="UF" htmlFor="state" error={errors.state?.message} required className="sm:col-span-1">
                  <Input
                    id="state"
                    maxLength={2}
                    placeholder="RJ"
                    value={stateValue}
                    onChange={(event) => setValue("state", event.target.value.toUpperCase().replace(/[^A-Z]/g, ""), { shouldValidate: true })}
                  />
                </Field>
                <Field label="Ponto de referência" htmlFor="reference" error={errors.reference?.message} className="sm:col-span-6">
                  <Input id="reference" placeholder="Ex.: próximo à praça, ao lado do mercado (opcional)" {...register("reference")} />
                </Field>
              </div>

              {cepMessage ? (
                <p
                  role="status"
                  className={cn(
                    "mt-3 rounded-xl px-3.5 py-2.5 text-xs font-semibold",
                    cepStatus === "error" ? "bg-warning-soft text-warning" : "bg-success-soft text-success",
                  )}
                >
                  {cepMessage}
                </p>
              ) : null}

              <div className="mt-5 border-t border-line pt-5">
                <Field
                  label="Bairro / região para a taxa de entrega"
                  htmlFor="zoneId"
                  error={errors.zoneId?.message}
                  hint="A taxa é definida pela região onde você mora. Em dúvida, escolha a mais próxima."
                  required
                >
                  <Select
                    id="zoneId"
                    value={zoneId}
                    onChange={(event) => setValue("zoneId", event.target.value, { shouldValidate: true })}
                  >
                    <option value="">Selecione seu bairro/região</option>
                    {zones.map((zone) => (
                      <option key={zone.id} value={String(zone.id)}>
                        {zone.name} — {formatBRL(zone.feeCents)}
                      </option>
                    ))}
                  </Select>
                </Field>
                {selectedZone ? (
                  <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-2xl bg-surface-2 px-4 py-3 text-sm">
                    <span className="font-bold text-heading">Taxa: {selectedZone.feeCents === 0 ? "grátis" : formatBRL(selectedZone.feeCents)}</span>
                    <span className="flex items-center gap-1.5 text-fg-soft">
                      <Clock className="size-4" /> Estimativa de {selectedZone.etaMinMinutes}–{selectedZone.etaMaxMinutes} min
                    </span>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}

          {/* Pagamento */}
          <section className="rounded-3xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <h2 className="font-display text-xl font-semibold text-heading">Forma de pagamento</h2>
            {hasNoPayment ? (
              <p className="mt-3 rounded-2xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger">
                Nenhuma forma de pagamento está habilitada agora. Fale com a loja.
              </p>
            ) : (
              <>
                <div className="mt-4 grid gap-3" role="group" aria-label="Forma de pagamento">
                  {availablePayments.map((option) => {
                    const active = paymentMethod === option.method;
                    return (
                      <button
                        key={option.method}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setValue("paymentMethod", option.method, { shouldValidate: true });
                          if (option.method !== "card") setValue("cardType", "");
                          if (option.method !== "cash") setValue("needsChange", false);
                        }}
                        className={cn(
                          "flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 text-left transition-all",
                          active ? "border-primary bg-primary-soft shadow-sm" : "border-line hover:border-gold-400",
                        )}
                      >
                        <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", active ? "bg-primary text-gold-300" : "bg-surface-3 text-brand-fg")}>
                          <option.icon className="size-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-heading">{option.label}</span>
                            <span className={cn("grid size-5 place-items-center rounded-full border-2", active ? "border-primary bg-primary text-cream-50" : "border-line-strong")}>
                              {active ? <Check className="size-3" strokeWidth={3} /> : null}
                            </span>
                          </span>
                          <span className="mt-0.5 block text-xs leading-relaxed text-fg-soft">{option.description}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {paymentMethod === "pix" ? (
                  <p className="mt-4 rounded-2xl border border-gold-400/40 bg-accent-soft/60 px-4 py-3 text-xs leading-relaxed text-accent-strong">
                    Ao finalizar, você será levado para a tela do pedido com o QR Code e a chave copia-e-cola do PIX no valor exato.
                    A confirmação é feita pela loja depois de conferir o pagamento no app do banco.
                  </p>
                ) : null}

                {paymentMethod === "card" ? (
                  <div className="mt-4">
                    <p id="card-type-label" className="text-sm font-semibold text-fg">
                      Débito ou crédito?
                    </p>
                    <div
                      className="mt-2 grid grid-cols-2 gap-2.5"
                      role="group"
                      aria-labelledby="card-type-label"
                      aria-describedby={errors.cardType?.message ? "card-type-error" : undefined}
                    >
                      {(
                        [
                          { value: "debit", label: "Débito" },
                          { value: "credit", label: "Crédito" },
                        ] as const
                      ).map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          aria-pressed={cardType === option.value}
                          onClick={() => setValue("cardType", option.value, { shouldValidate: true })}
                          className={cn(
                            "h-11 cursor-pointer rounded-xl border-2 text-sm font-bold transition-all",
                            cardType === option.value
                              ? "border-primary bg-primary text-cream-50"
                              : "border-line bg-surface text-brand-fg hover:border-gold-500",
                          )}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                    {errors.cardType?.message ? (
                      <p id="card-type-error" role="alert" className="mt-1.5 text-xs font-semibold text-danger">
                        {errors.cardType.message}
                      </p>
                    ) : (
                      <p className="mt-2 text-xs text-fg-soft">O pagamento é feito na maquininha no momento da {isDelivery ? "entrega" : "retirada"}.</p>
                    )}
                  </div>
                ) : null}

                {paymentMethod === "cash" ? (
                  <div className="mt-4">
                    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold text-fg">
                      <input
                        type="checkbox"
                        checked={needsChange}
                        onChange={(event) => {
                          setValue("needsChange", event.target.checked, { shouldValidate: true });
                          if (!event.target.checked) setValue("changeFor", "", { shouldValidate: true });
                        }}
                        className="size-4.5 cursor-pointer accent-[var(--color-wine-700)]"
                      />
                      Vou precisar de troco
                    </label>
                    {needsChange ? (
                      <Field
                        label="Troco para quanto?"
                        htmlFor="changeFor"
                        error={errors.changeFor?.message ?? (changeInsufficient ? `O troco precisa ser de pelo menos ${formatBRL(totalCents)}.` : undefined)}
                        hint={`Total do pedido: ${formatBRL(totalCents)}`}
                        className="mt-3 max-w-xs"
                      >
                        <Input
                          id="changeFor"
                          inputMode="decimal"
                          placeholder="Ex.: 50,00"
                          value={changeForValue}
                          onChange={(event) => {
                            const raw = event.target.value.replace(/[^\d.,]/g, "");
                            setValue("changeFor", raw, { shouldValidate: true });
                          }}
                        />
                      </Field>
                    ) : (
                      <p className="mt-2 text-xs text-fg-soft">Sem troco: prepare o valor exato, por favor.</p>
                    )}
                  </div>
                ) : null}
              </>
            )}
          </section>

          {/* Observações */}
          <section className="rounded-3xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <h2 className="font-display text-xl font-semibold text-heading">Observações do pedido</h2>
            <Field label="Algum recado para a cozinha ou para a entrega?" htmlFor="notes" error={errors.notes?.message} className="mt-3">
              <Textarea
                id="notes"
                rows={3}
                maxLength={400}
                placeholder="Ex.: entregar na portaria, tocar o interfone do apto 12, caprichar na salada..."
                {...register("notes")}
              />
            </Field>
          </section>
        </div>

        {/* Resumo */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-3xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-xl font-semibold text-heading">Resumo do pedido</h2>
              <Link to="/cardapio" className="inline-flex min-h-11 items-center px-1 text-xs font-bold text-brand-fg hover:text-accent">
                Editar cardápio
              </Link>
            </div>

            <ul className="mt-4 max-h-72 space-y-3 overflow-y-auto pr-1">
              {items.map((item) => {
                const paidOptions = item.options.filter((option) => option.priceCents > 0);
                return (
                  <li key={item.key} className="flex gap-3">
                    <div className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-surface-3">
                      {item.imageUrl ? <img src={item.imageUrl} alt="" className="size-full object-cover" /> : null}
                      <span className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] leading-5 font-bold text-cream-50">
                        {item.quantity}×
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm leading-snug font-bold text-heading">{item.name}</p>
                      {paidOptions.length > 0 ? (
                        <p className="text-xs text-fg-soft">{paidOptions.map((option) => option.name).join(", ")}</p>
                      ) : null}
                      {item.includes ? <p className="text-[11px] font-semibold text-success">{item.includes}</p> : null}
                      {item.notes ? <p className="text-[11px] text-fg-soft italic">Obs.: {item.notes}</p> : null}
                    </div>
                    <p className="shrink-0 text-sm font-bold text-heading">{formatBRL(item.unitPriceCents * item.quantity)}</p>
                  </li>
                );
              })}
            </ul>

            <div className="mt-4 space-y-2 border-t border-dashed border-line pt-4 text-sm">
              <div className="flex justify-between text-fg-soft">
                <span>Subtotal</span>
                <span className="font-semibold text-fg">{formatBRL(subtotalCents)}</span>
              </div>
              <div className="flex justify-between text-fg-soft">
                <span>Taxa de entrega</span>
                <span className="font-semibold text-fg">
                  {!isDelivery ? "Retirada" : selectedZone ? (deliveryFee === 0 ? "Grátis" : formatBRL(deliveryFee)) : "a calcular"}
                </span>
              </div>
              <div className="flex items-baseline justify-between border-t border-line pt-3">
                <span className="font-bold text-heading">Total</span>
                <span className="font-display text-2xl font-semibold text-heading">{formatBRL(totalCents)}</span>
              </div>
            </div>

            {belowMin && state.isOpen ? (
              <p className="mt-3 rounded-xl bg-accent-soft px-3.5 py-2.5 text-xs leading-relaxed font-semibold text-accent-strong">
                O pedido mínimo para entrega é {formatBRL(minOrder)}. Faltam {formatBRL(minOrder - subtotalCents)} — adicione mais
                itens ou escolha a retirada.
              </p>
            ) : null}

            {!state.isOpen ? (
              <p className="mt-3 rounded-xl bg-danger-soft px-3.5 py-2.5 text-xs leading-relaxed font-semibold text-danger">
                A loja está fechada agora. {state.message}
              </p>
            ) : null}

            <Button
              type="submit"
              size="lg"
              variant="primary"
              className="mt-4 hidden w-full lg:inline-flex"
              loading={isSubmitting}
              disabled={isSubmitting || !state.isOpen || belowMin || hasNoPayment || items.length === 0}
            >
              {paymentMethod === "pix" ? "Finalizar e gerar PIX" : "Finalizar pedido"}
            </Button>

            <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-fg-soft">
              <UtensilsCrossed className="mt-0.5 size-3.5 shrink-0" />
              Os valores são conferidos pela loja no momento do pedido. Em breve você receberá o código para acompanhar tudo por aqui.
            </p>
          </div>

          <Link
            to="/cardapio"
            className="mt-2 hidden min-h-11 items-center justify-center gap-1.5 text-sm font-bold text-brand-fg hover:text-accent lg:flex"
          >
            ← Continuar escolhendo no cardápio
          </Link>
        </aside>
      </div>

      {/* Barra fixa mobile */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-page/95 px-4 pt-3 pb-4 safe-bottom backdrop-blur-md lg:hidden">
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <div className="shrink-0 leading-tight">
            <p className="text-[11px] font-semibold text-fg-soft">Total</p>
            <p className="font-display text-xl font-semibold text-heading">{formatBRL(totalCents)}</p>
          </div>
          <Button
            type="submit"
            size="lg"
            variant="primary"
            className="h-12 flex-1"
            loading={isSubmitting}
            disabled={isSubmitting || !state.isOpen || belowMin || hasNoPayment || items.length === 0}
          >
            {!state.isOpen ? "Loja fechada" : belowMin ? "Abaixo do mínimo" : paymentMethod === "pix" ? "Finalizar e gerar PIX" : "Finalizar pedido"}
          </Button>
        </div>
      </div>
      <div className="h-20 lg:hidden" />
    </form>
    </main>
  );
}

export function CheckoutPage() {
  const { data: store, isLoading, isError, refetch } = useStore();
  const { items } = useCart();
  usePageTitle(items.length === 0 ? "Sacola vazia — Maria's Gourmet" : "Finalizar pedido — Maria's Gourmet");

  if (isLoading) return <PageLoader label="Preparando o checkout..." />;
  if (isError || !store) {
    return (
      <div className="min-h-dvh bg-page">
        <SkipLink />
        <main id="conteudo" tabIndex={-1} className="grid min-h-dvh place-items-center focus:outline-none">
          <ErrorState
            titleAs="h1"
            message="Não conseguimos carregar os dados da loja. Tente novamente."
            onRetry={() => void refetch()}
          />
        </main>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="min-h-dvh bg-page">
        <SkipLink />
        <StoreHeader state={store.state} showCart={false} backTo="/cardapio" backLabel="Voltar ao cardápio" />
        <main id="conteudo" tabIndex={-1} className="mx-auto flex max-w-md flex-col items-center gap-4 px-5 py-20 text-center focus:outline-none">
          <div className="grid size-20 place-items-center rounded-full bg-primary-soft text-brand-fg" aria-hidden>
            <ShoppingBag className="size-8" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-heading">Sua sacola está vazia</h1>
          <p className="text-sm leading-relaxed text-fg-soft">
            Escolha suas quentinhas favoritas no cardápio para montar o pedido. Lembre-se: toda quentinha acompanha salada à parte
            grátis.
          </p>
          <Link
            to="/cardapio"
            className="mt-2 inline-flex h-12 items-center gap-2 rounded-2xl bg-primary px-6 text-sm font-bold text-cream-50 transition-colors hover:bg-primary-hover"
          >
            <UtensilsCrossed className="size-4" /> Ir para o cardápio
          </Link>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-page">
      <SkipLink />
      <StoreHeader state={store.state} showCart={false} backTo="/cardapio" backLabel="Voltar ao cardápio" />
      <CheckoutForm store={store} />
    </div>
  );
}
