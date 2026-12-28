import { Clock, Search, ShoppingBag, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { ProductDto } from "../../shared/types";
import { CartDrawer } from "../components/CartDrawer";
import { StoreFooter } from "../components/Footer";
import { ProductCard } from "../components/ProductCard";
import { ProductModal } from "../components/ProductModal";
import { StoreHeader } from "../components/StoreHeader";
import { Button, ErrorState, PageLoader, SkipLink } from "../components/ui";
import { useCart } from "../lib/cart";
import { cn, formatBRL } from "../lib/format";
import { useStore } from "../lib/store";
import { usePageTitle } from "../lib/use-page-title";

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function MenuPage() {
  usePageTitle("Cardápio — Maria's Gourmet");
  const { data: store, isLoading, isError, refetch } = useStore();
  const { totalItems, subtotalCents, openCart } = useCart();
  const [selectedProduct, setSelectedProduct] = useState<ProductDto | null>(null);
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>("");

  const normalizedSearch = normalize(search);
  const filteredProducts = useMemo(() => {
    if (!store) return [];
    if (!normalizedSearch) return store.products;
    return store.products.filter((product) =>
      normalize(`${product.name} ${product.description} ${product.includes}`).includes(normalizedSearch),
    );
  }, [store, normalizedSearch]);

  if (isLoading) return <PageLoader label="Abrindo o cardápio..." />;
  if (isError || !store) {
    return (
      <div className="min-h-dvh bg-page">
        <SkipLink />
        <main id="conteudo" tabIndex={-1} className="grid min-h-dvh place-items-center focus:outline-none">
          <ErrorState
            titleAs="h1"
            message="Não conseguimos carregar o cardápio agora. Tente novamente em instantes."
            onRetry={() => void refetch()}
          />
        </main>
      </div>
    );
  }

  const { settings, state, categories } = store;
  const categoriesWithProducts = categories.filter((category) => filteredProducts.some((product) => product.categoryId === category.id));
  const searching = normalizedSearch.length > 0;
  const deliveryEta = store.deliveryEta;

  function scrollToCategory(slug: string) {
    setActiveCategory(slug);
    const element = document.getElementById(`categoria-${slug}`);
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    element?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }

  return (
    <div className={cn("min-h-dvh bg-page", totalItems > 0 && "pb-24 lg:pb-0")}>
      <SkipLink />
      <StoreHeader state={state} />

      <main id="conteudo" tabIndex={-1} className="focus:outline-none">
      {/* Cabeçalho do cardápio */}
      <section className="pattern-wine relative overflow-hidden text-cream-50">
        <div className="pattern-dots pointer-events-none absolute inset-0 opacity-30" aria-hidden />
        <div className="relative mx-auto max-w-6xl px-5 py-9 sm:px-6 lg:px-8 lg:py-11">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-bold tracking-[0.22em] text-gold-300 uppercase">Cardápio</p>
              <h1 className="mt-2 text-balance font-display text-3xl font-semibold sm:text-4xl lg:text-[2.6rem]">
                O que vai deixar o seu dia mais gostoso hoje?
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-cream-100 sm:text-base">
                Quentinhas caseiras de tamanho único, sempre com salada à parte grátis. Escolha os seus favoritos e monte a sacola.
              </p>
            </div>
            <div className="price-spotlight inline-flex w-fit shrink-0 items-center gap-3 rounded-3xl border border-gold-300/60 bg-gradient-to-br from-gold-500 via-gold-400 to-gold-500 px-5 py-3 text-wine-950 shadow-xl">
              <span className="price-shimmer" aria-hidden />
              <div className="relative flex items-baseline gap-0.5">
                <span className="text-xs font-extrabold text-wine-900">R$</span>
                <span className="font-display text-4xl leading-none font-bold text-wine-950">12</span>
                <span className="font-display text-lg leading-none font-bold text-wine-900">,00</span>
              </div>
              <div className="relative border-l border-wine-950/20 pl-3 leading-tight">
                <p className="text-[10px] font-extrabold tracking-wider text-wine-900 uppercase">Tamanho único</p>
                <p className="text-xs font-extrabold text-wine-950">+ Salada grátis</p>
              </div>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold">
            <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5", state.isOpen ? "bg-leaf-500/25 text-emerald-100" : "bg-red-500/25 text-red-100")}>
              <span className={cn("size-1.5 rounded-full", state.isOpen ? "bg-emerald-300" : "bg-red-300")} />
              {state.isOpen ? "Aberto agora" : "Fechado agora"}
            </span>
            {settings.delivery.enabled && deliveryEta ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-cream-50/10 px-3 py-1.5 text-cream-100">
                <Clock className="size-3.5" /> Entrega em {deliveryEta.minMinutes}–{deliveryEta.maxMinutes} min
              </span>
            ) : null}
            {settings.delivery.pickupEnabled ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-cream-50/10 px-3 py-1.5 text-cream-100">
                Retirada disponível
              </span>
            ) : null}
          </div>
        </div>
      </section>

      {!state.isOpen ? (
        <div className="border-b border-danger-line bg-danger-soft">
          <div className="mx-auto flex max-w-6xl items-start gap-2.5 px-5 py-3.5 text-sm text-danger sm:px-6 lg:px-8">
            <Clock className="mt-0.5 size-4 shrink-0" />
            <p>
              <strong className="font-bold">Estamos fechados no momento.</strong> {state.message}. Você pode ver o cardápio, mas os
              pedidos voltam a ser aceitos quando abrirmos.
            </p>
          </div>
        </div>
      ) : null}

      {/* Busca + categorias */}
      <div className="sticky top-18 z-30 border-b border-line bg-page/95 backdrop-blur-md sm:top-20">
        <div className="mx-auto max-w-6xl px-5 py-3 sm:px-6 lg:px-8">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-4.5 -translate-y-1/2 text-fg-soft/60" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar no cardápio: carne, frango, costela, suco..."
              aria-label="Buscar no cardápio"
              className="h-11 w-full rounded-2xl border border-line bg-surface pr-12 pl-11 text-[15px] text-fg placeholder:text-fg-soft/85 focus:border-gold-500 focus:ring-2 focus:ring-gold-400/35 focus:outline-none"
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

          {!searching ? (
            <div className="no-scrollbar -mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-0.5">
              {categoriesWithProducts.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => scrollToCategory(category.slug)}
                  className={cn(
                    "inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-full border px-4 text-sm font-bold whitespace-nowrap transition-all",
                    activeCategory === category.slug
                      ? "border-primary bg-primary text-cream-50 shadow-sm"
                      : "border-line bg-surface text-brand-fg hover:border-gold-500 hover:bg-accent-soft/60",
                  )}
                >
                  {category.name}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-6 lg:px-8 lg:py-10">
        <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {searching
            ? `${filteredProducts.length} ${filteredProducts.length === 1 ? "item encontrado" : "itens encontrados"} para “${search}”.`
            : ""}
        </p>
        {filteredProducts.length === 0 ? (
          <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
            <div className="grid size-16 place-items-center rounded-full bg-primary-soft text-brand-fg">
              <Search className="size-7" />
            </div>
            <h2 className="font-display text-xl font-semibold text-heading">Nada encontrado por aqui</h2>
            <p className="text-sm leading-relaxed text-fg-soft">
              Não achamos nenhum item para “{search}”. Tente buscar por outro sabor ou veja o cardápio completo.
            </p>
            <Button variant="outline" onClick={() => setSearch("")}>
              Limpar busca
            </Button>
          </div>
        ) : searching ? (
          <section>
            <h2 className="font-display text-2xl font-semibold text-heading">
              Resultados para “{search}” <span className="font-sans text-base font-medium text-fg-soft">({filteredProducts.length})</span>
            </h2>
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredProducts.map((product) => (
                <ProductCard key={product.id} product={product} onSelect={setSelectedProduct} />
              ))}
            </div>
          </section>
        ) : (
          <div className="space-y-12">
            {categoriesWithProducts.map((category) => {
              const products = filteredProducts.filter((product) => product.categoryId === category.id);
              return (
                <section key={category.id} id={`categoria-${category.slug}`} className="scroll-mt-52 sm:scroll-mt-54">
                  <div className="mb-4 flex items-end justify-between gap-4">
                    <div>
                      <h2 className="font-display text-2xl font-semibold text-heading sm:text-[1.7rem]">{category.name}</h2>
                      {category.description ? <p className="mt-1 text-sm leading-relaxed text-fg-soft">{category.description}</p> : null}
                    </div>
                    <span className="hidden shrink-0 text-xs font-semibold text-fg-soft sm:block">
                      {products.length} {products.length === 1 ? "item" : "itens"}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {products.map((product) => (
                      <ProductCard key={product.id} product={product} onSelect={setSelectedProduct} />
                    ))}
                  </div>
                </section>
              );
            })}

            {settings.delivery.minOrderCents > 0 ? (
              <p className="rounded-2xl border border-gold-400/40 bg-accent-soft/60 px-4 py-3 text-sm text-accent-strong">
                Pedido mínimo para entrega: <strong>{formatBRL(settings.delivery.minOrderCents)}</strong>. Na retirada não há valor
                mínimo.
              </p>
            ) : null}

            {totalItems === 0 ? (
              <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-line-strong bg-surface-2/60 px-6 py-10 text-center">
                <ShoppingBag className="size-7 text-brand-fg/50" />
                <p className="max-w-md text-sm leading-relaxed text-fg-soft">
                  Sua sacola está vazia. Toque em <strong className="text-heading">Adicionar</strong> na sua quentinha favorita para
                  começar o pedido.
                </p>
                <Link to="/" className="inline-flex min-h-11 items-center text-sm font-bold text-brand-fg hover:text-accent">
                  Voltar para o início
                </Link>
              </div>
            ) : null}
          </div>
        )}
      </div>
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

      {/* Barra de sacola no mobile */}
      {totalItems > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-40 px-4 pt-2 pb-4 safe-bottom lg:hidden">
          <button
            type="button"
            onClick={openCart}
            aria-label={`Ver sacola com ${totalItems} ${totalItems === 1 ? "item" : "itens"}, total ${formatBRL(subtotalCents)}`}
            className="mx-auto flex h-14 w-full max-w-lg cursor-pointer items-center justify-between gap-3 rounded-2xl bg-primary px-5 text-cream-50 shadow-[0_18px_40px_-12px_rgb(42_7_11/0.7)] transition-transform active:scale-[0.99]"
          >
            <span className="flex items-center gap-2.5 text-sm font-bold">
              <span className="relative grid size-9 place-items-center rounded-full bg-gold-500 text-wine-900">
                <ShoppingBag className="size-4.5" />
                <span className="absolute -top-1.5 -right-1.5 grid min-w-5 place-items-center rounded-full bg-cream-50 px-1 text-[11px] leading-5 font-extrabold text-wine-800 ring-2 ring-wine-700">
                  {totalItems}
                </span>
              </span>
              Ver sacola
            </span>
            <span className="font-display text-lg font-semibold text-gold-300">{formatBRL(subtotalCents)}</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
