import { ArrowLeft, ShoppingBag, UtensilsCrossed } from "lucide-react";
import { Link } from "react-router-dom";
import { StoreFooter } from "../components/Footer";
import { StoreHeader } from "../components/StoreHeader";
import { useStore } from "../lib/store";

export function NotFoundPage() {
  const { data } = useStore();

  return (
    <div className="flex min-h-dvh flex-col bg-cream-50">
      <StoreHeader state={data?.state} showCart={false} />

      <main className="flex flex-1 items-center justify-center px-4 py-14 sm:px-6">
        <div className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-wine-700/8 bg-white px-6 py-10 text-center shadow-[var(--shadow-card)] sm:px-10 sm:py-12">
          <div className="pattern-dots pointer-events-none absolute inset-x-0 top-0 h-24 opacity-40" aria-hidden />
          <div className="relative">
            <p className="font-display text-7xl leading-none font-semibold text-wine-700/15 sm:text-8xl">404</p>
            <span className="mx-auto -mt-6 grid size-14 place-items-center rounded-2xl bg-gold-500 text-wine-900 shadow-[var(--shadow-soft)]">
              <UtensilsCrossed className="size-6" />
            </span>
            <h1 className="mt-5 font-display text-3xl leading-tight font-semibold text-wine-900">Essa página saiu do cardápio</h1>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-ink-soft">
              O endereço que você abriu não existe ou foi movido. Que tal voltar para a página inicial e escolher sua quentinha?
            </p>

            <div className="mt-7 flex flex-col justify-center gap-2.5 sm:flex-row">
              <Link
                to="/"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-wine-700 px-5 text-sm font-semibold text-cream-50 shadow-sm transition-colors hover:bg-wine-600"
              >
                <ArrowLeft className="size-4" /> Voltar ao início
              </Link>
              <Link
                to="/cardapio"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-wine-700/25 bg-white px-5 text-sm font-semibold text-wine-700 transition-colors hover:bg-wine-700 hover:text-cream-50"
              >
                <ShoppingBag className="size-4" /> Ver cardápio
              </Link>
            </div>
          </div>
        </div>
      </main>

      {data ? <StoreFooter settings={data.settings} /> : null}
    </div>
  );
}
