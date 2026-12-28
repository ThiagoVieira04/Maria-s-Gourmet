import { ArrowRight, Bike, Check, Clock, CreditCard, MapPin, Salad, ShoppingBag, Sparkles, Store, UtensilsCrossed } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import type { ProductDto } from "../../shared/types";
import { CartDrawer } from "../components/CartDrawer";
import { StoreFooter } from "../components/Footer";
import { Logo } from "../components/Logo";
import { FeaturedCard } from "../components/ProductCard";
import { ProductModal } from "../components/ProductModal";
import { SmartImage } from "../components/SmartImage";
import { StoreHeader } from "../components/StoreHeader";
import { ErrorState, PageLoader, SectionTitle, SkipLink } from "../components/ui";
import { useStore } from "../lib/store";
import { usePageTitle } from "../lib/use-page-title";

const STEPS = [
  {
    icon: ShoppingBag,
    title: "Escolha sua quentinha",
    text: "Monte a sacola pelo cardápio. Tamanho único por R$ 12,00, com salada à parte grátis.",
  },
  {
    icon: MapPin,
    title: "Informe onde receber",
    text: "Entrega em Piabetá e região ou retirada. O CEP preenche o endereço para você.",
  },
  {
    icon: CreditCard,
    title: "Pague do seu jeito",
    text: "PIX na hora, dinheiro ou cartão na entrega/retirada. Acompanhe o pedido pelo link.",
  },
];

export function HomePage() {
  usePageTitle("Maria's Gourmet — Quentinhas caseiras em Piabetá, Magé/RJ");
  const { data: store, isLoading, isError, refetch } = useStore();
  const [selectedProduct, setSelectedProduct] = useState<ProductDto | null>(null);

  if (isLoading) return <PageLoader label="Preparando o cardápio..." />;
  if (isError || !store) {
    return (
      <div className="min-h-dvh bg-page">
        <SkipLink />
        <main id="conteudo" tabIndex={-1} className="grid min-h-dvh place-items-center focus:outline-none">
          <ErrorState
            titleAs="h1"
            message="Não conseguimos carregar a loja agora. Verifique sua conexão e tente novamente."
            onRetry={() => void refetch()}
          />
        </main>
      </div>
    );
  }

  const { settings, state } = store;
  const featured = store.products.filter((product) => product.featured && product.active).slice(0, 3);
  const highlights = featured.length > 0 ? featured : store.products.slice(0, 3);
  const hasPickup = settings.delivery.pickupEnabled;
  const hasDelivery = settings.delivery.enabled;

  return (
    <div className="min-h-dvh bg-page">
      <SkipLink />
      <StoreHeader state={state} />

      <main id="conteudo" tabIndex={-1} className="focus:outline-none">
      {/* Hero */}
      <section className="pattern-wine relative overflow-hidden text-cream-50">
        <div className="pattern-dots pointer-events-none absolute inset-0 opacity-40" aria-hidden />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-5 pt-10 pb-14 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12 lg:px-8 lg:pt-16 lg:pb-20">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-gold-400/40 bg-gold-500/10 px-3.5 py-1.5 text-xs font-bold tracking-wide text-gold-300">
              <Sparkles className="size-3.5" /> Quentinhas caseiras em Piabetá, Magé/RJ
            </span>
            <h1 className="mt-5 text-balance font-display text-[2.35rem] leading-[1.08] font-semibold tracking-tight sm:text-5xl lg:text-[3.4rem]">
              Faça seu pedido pelo nosso link e receba no{" "}
              <em className="text-gold-400 not-italic underline decoration-gold-500/50 decoration-2 underline-offset-[6px]">
                conforto do seu lar.
              </em>
            </h1>
            <p className="mt-5 max-w-xl text-pretty text-base leading-relaxed text-cream-100 sm:text-lg">
              Comida de verdade, feita com carinho: arroz soltinho, feijão temperado, carne no ponto e{" "}
              <strong className="font-bold text-cream-50">salada à parte grátis</strong> em todas as quentinhas.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-4">
              <div className="flex items-baseline gap-2 rounded-2xl border border-gold-400/30 bg-wine-950/40 px-4 py-2.5">
                <span className="text-xs font-semibold tracking-wide text-gold-300 uppercase">Quentinha completa</span>
                <span className="font-display text-3xl font-semibold text-gold-400">R$ 12</span>
                <span className="text-sm text-cream-100/70">tamanho único</span>
              </div>
            </div>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link
                to="/cardapio"
                className="inline-flex h-13 items-center justify-center gap-2 rounded-2xl bg-gold-500 px-7 text-base font-extrabold text-wine-900 shadow-[0_12px_30px_-12px_rgb(210_154_53/0.8)] transition-all hover:-translate-y-0.5 hover:bg-gold-400"
              >
                <UtensilsCrossed className="size-5" /> Ver cardápio e pedir
              </Link>
              <a
                href="#como-funciona"
                className="inline-flex h-13 items-center justify-center gap-2 rounded-2xl border border-cream-50/25 px-6 text-base font-semibold text-cream-50 transition-colors hover:bg-cream-50/10"
              >
                Como funciona <ArrowRight className="size-4" />
              </a>
            </div>

            {!state.isOpen ? (
              <div className="mt-6 flex items-start gap-2.5 rounded-2xl border border-red-300/25 bg-red-950/30 px-4 py-3 text-sm text-red-100">
                <Clock className="mt-0.5 size-4 shrink-0" />
                <p>
                  <strong className="font-bold">Estamos fechados agora.</strong> {state.message}
                </p>
              </div>
            ) : (
              <p className="mt-6 flex items-center gap-2 text-sm font-semibold text-emerald-200">
                <span className="relative flex size-2.5">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-300 opacity-70" />
                  <span className="relative inline-flex size-2.5 rounded-full bg-emerald-300" />
                </span>
                {state.message}
              </p>
            )}
          </div>

          <div className="relative mx-auto w-full max-w-md animate-fade-up lg:max-w-none">
            <div className="absolute -inset-4 rounded-[2.5rem] bg-gold-500/20 blur-2xl" aria-hidden />
            <div className="relative overflow-hidden rounded-[2rem] border-4 border-gold-400/40 shadow-2xl">
              <SmartImage
                src="/images/hero-quentinha.jpg"
                alt="Quentinha completa da Maria's Gourmet com arroz, feijão, costela cozida, ovo, farofa e legumes"
                className="aspect-[4/3] w-full object-cover"
                width={1200}
                height={900}
                loading="eager"
                fetchPriority="high"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-wine-950/90 via-wine-950/40 to-transparent p-5 pt-16 pb-20 sm:pb-16">
                <p className="text-xs font-bold tracking-[0.18em] text-gold-300 uppercase">Feito hoje, com carinho</p>
              </div>
            </div>
            <div className="absolute -top-4 -left-3 rotate-[-6deg] rounded-2xl bg-cream-50 px-4 py-3 text-wine-900 shadow-xl sm:-left-6">
              <div className="flex items-center gap-2.5">
                <Logo className="size-14 rounded-2xl sm:size-16" priority animated />
                <div className="leading-tight">
                  <p className="font-display text-base font-semibold">Maria's Gourmet</p>
                  <p className="text-[11px] font-semibold text-gold-700">Sabor de comida de casa</p>
                </div>
              </div>
            </div>
            <div className="absolute -right-2 -bottom-5 rounded-2xl bg-gold-500 px-4 py-3 text-wine-900 shadow-xl sm:-right-5">
              <p className="text-[11px] font-extrabold tracking-wide uppercase">Salada à parte</p>
              <p className="font-display text-lg leading-tight font-semibold">grátis em toda quentinha</p>
            </div>
          </div>
        </div>
      </section>

      {/* Benefícios */}
      <section className="border-b border-line bg-surface-2">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-4 px-5 py-7 sm:px-6 lg:grid-cols-4 lg:gap-6 lg:px-8">
          {[
            { icon: Salad, title: "Salada à parte grátis", text: "Acompanha todas as quentinhas, sem custo." },
            { icon: UtensilsCrossed, title: "Tamanho único", text: "Quentinha completa por apenas R$ 12,00." },
            ...(hasDelivery
              ? [{ icon: Bike, title: "Entrega em Piabetá", text: "E região, com taxa justa por bairro." }]
              : []),
            ...(hasPickup
              ? [{ icon: Store, title: "Retirada fácil", text: "Peça e retire sem pagar taxa de entrega." }]
              : []),
          ]
            .slice(0, 4)
            .map((benefit) => (
              <div key={benefit.title} className="flex items-start gap-3">
                <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary text-gold-300">
                  <benefit.icon className="size-5" />
                </div>
                <div>
                  <p className="font-sans text-sm font-bold text-heading">{benefit.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-fg-soft sm:text-[13px]">{benefit.text}</p>
                </div>
              </div>
            ))}
        </div>
      </section>

      {/* Destaques */}
      <section className="mx-auto max-w-6xl px-5 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <SectionTitle
            eyebrow="Feito com carinho"
            title="Os queridinhos da casa"
            description="Receitas caseiras que saem quentinhas da nossa cozinha para a sua mesa."
          />
          <Link
            to="/cardapio"
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-sm font-bold text-brand-fg transition-colors hover:text-accent"
          >
            Ver cardápio completo <ArrowRight className="size-4" />
          </Link>
        </div>

        <div className="mt-9 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {highlights.map((product) => (
            <FeaturedCard key={product.id} product={product} onSelect={setSelectedProduct} />
          ))}
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 rounded-3xl border border-gold-400/40 bg-gradient-to-r from-accent-soft to-surface-2 px-6 py-6 sm:flex-row sm:px-8">
          <div>
            <p className="font-display text-xl font-semibold text-heading">Quentinha completa por R$ 12,00</p>
            <p className="mt-1 text-sm text-fg-soft">
              Tamanho único, com arroz, feijão, carne, acompanhamento e salada à parte grátis.
            </p>
          </div>
          <Link
            to="/cardapio"
            className="inline-flex h-12 shrink-0 items-center gap-2 rounded-2xl bg-primary px-6 text-sm font-bold text-cream-50 shadow-sm transition-colors hover:bg-primary-hover"
          >
            Escolher minha quentinha <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>

      {/* Salada à parte */}
      <section className="mx-auto max-w-6xl px-5 pt-2 pb-16 sm:px-6 lg:px-8 lg:pb-20">
        <div className="grid items-center gap-8 overflow-hidden rounded-[2.5rem] border border-gold-400/40 bg-gradient-to-br from-accent-soft/70 via-surface-2 to-surface p-5 shadow-[var(--shadow-card)] sm:p-8 lg:grid-cols-[0.95fr_1.05fr] lg:gap-12 lg:p-10">
          <div className="relative mx-auto w-full max-w-lg lg:max-w-none">
            <div className="overflow-hidden rounded-[1.75rem] border-2 border-gold-400/50 shadow-[var(--shadow-soft)]">
              <SmartImage
                src="/images/salada.jpg"
                alt="Saladas porcionadas em potes com cenoura, vagem e ovo"
                className="aspect-[4/3] w-full object-cover"
                width={1000}
                height={750}
                loading="lazy"
              />
            </div>
            <div className="absolute -right-2 -bottom-4 rotate-[-3deg] rounded-2xl bg-primary px-4 py-2.5 text-cream-50 shadow-xl sm:-right-4">
              <p className="text-[10px] font-extrabold tracking-[0.18em] text-gold-300 uppercase">Salada à parte</p>
              <p className="font-display text-lg leading-tight font-semibold">Grátis em toda quentinha</p>
            </div>
          </div>

          <div>
            <SectionTitle
              eyebrow="Acompanhamento da casa"
              title="Salada à parte, sempre por conta da casa"
              description="Cenoura, vagem e ovo, preparados com carinho e embalados à parte para chegar fresquinhos na sua casa. Vai junto com a quentinha, sem custo extra."
            />
            <ul className="mt-6 flex flex-wrap gap-2">
              {["Cenoura", "Vagem", "Ovo", "Embalada à parte"].map((item) => (
                <li
                  key={item}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm font-bold text-brand-fg"
                >
                  <Check className="size-4 text-success" aria-hidden /> {item}
                </li>
              ))}
            </ul>
            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Link
                to="/cardapio"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-primary px-6 text-sm font-bold text-cream-50 shadow-sm transition-colors hover:bg-primary-hover"
              >
                Escolher minha quentinha <ArrowRight className="size-4" />
              </Link>
              <p className="inline-flex items-center gap-2 text-sm font-semibold text-success">
                <Salad className="size-4" aria-hidden /> Já inclusa no pedido
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Como funciona */}
      <section id="como-funciona" className="scroll-mt-20 border-y border-line bg-surface-2 py-16 lg:py-20">
        <div className="mx-auto max-w-6xl px-5 sm:px-6 lg:px-8">
          <SectionTitle
            align="center"
            eyebrow="Simples assim"
            title="Como funciona"
            description="Do link à sua mesa em três passos. Sem aplicativo para instalar, sem cadastro complicado."
          />
          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <div key={step.title} className="relative rounded-3xl border border-line bg-surface p-6 shadow-[var(--shadow-card)]">
                <span className="absolute top-5 right-5 font-display text-4xl leading-none font-semibold text-gold-600">
                  0{index + 1}
                </span>
                <div className="grid size-12 place-items-center rounded-2xl bg-primary text-gold-300">
                  <step.icon className="size-5.5" />
                </div>
                <h3 className="mt-4 font-display text-xl font-semibold text-heading">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-fg-soft">{step.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Faixa final */}
      <section className="mx-auto max-w-6xl px-5 pt-16 sm:px-6 lg:px-8">
        <div className="pattern-wine relative overflow-hidden rounded-[2rem] px-6 py-10 text-center text-cream-50 sm:px-10 sm:py-12">
          <div className="pattern-dots pointer-events-none absolute inset-0 opacity-30" aria-hidden />
          <div className="relative">
            <Logo className="mx-auto size-20 rounded-3xl sm:size-24" animated />
            <h2 className="mx-auto mt-5 max-w-2xl text-balance font-display text-3xl font-semibold sm:text-4xl">
              Bateu a fome? A gente resolve com uma quentinha caprichada.
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-cream-100 sm:text-base">
              {settings.store.addressLine} • PIX, dinheiro ou cartão na entrega/retirada.
            </p>
            <Link
              to="/cardapio"
              className="mt-7 inline-flex h-13 items-center gap-2 rounded-2xl bg-gold-500 px-8 text-base font-extrabold text-wine-900 shadow-lg transition-all hover:-translate-y-0.5 hover:bg-gold-400"
            >
              Fazer meu pedido <ArrowRight className="size-5" />
            </Link>
          </div>
        </div>
      </section>
      </main>

      <StoreFooter settings={settings} />
      <CartDrawer store={store} />
      {selectedProduct ? (
        <ProductModal
          key={selectedProduct.id}
          product={selectedProduct}
          storeOpen={state.isOpen}
          closedMessage={state.message}
          onClose={() => setSelectedProduct(null)}
        />
      ) : null}
    </div>
  );
}
