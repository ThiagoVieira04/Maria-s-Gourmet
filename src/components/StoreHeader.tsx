import { ArrowLeft, ShoppingBag } from "lucide-react";
import { Link } from "react-router-dom";
import type { StoreState } from "../../shared/types";
import { useCart } from "../lib/cart";
import { cn } from "../lib/format";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";

export function StoreHeader({
  state,
  showCart = true,
  backTo,
  backLabel = "Voltar",
}: {
  state?: StoreState;
  showCart?: boolean;
  backTo?: string;
  backLabel?: string;
}) {
  const { totalItems, openCart } = useCart();

  return (
    <header className="sticky top-0 z-40 border-b border-gold-500/15 bg-wine-900/95 text-cream-50 shadow-[0_8px_30px_-18px_rgb(0_0_0/0.6)] backdrop-blur-md">
      <div className="mx-auto flex h-18 max-w-6xl items-center justify-between gap-3 px-4 sm:h-20 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
          {backTo ? (
            <Link
              to={backTo}
              aria-label={backLabel}
              className="grid size-11 shrink-0 place-items-center rounded-full text-cream-100 transition-colors hover:bg-cream-50/10"
            >
              <ArrowLeft className="size-5" />
            </Link>
          ) : null}
          <Link to="/" className="flex min-w-0 items-center gap-2 rounded-2xl sm:gap-2.5">
            <Logo className="size-11 rounded-2xl sm:size-14" priority animated />
            <span className={cn("min-w-0", backTo && "hidden min-[360px]:block")}>
              <span className="block truncate font-display text-base leading-tight font-semibold text-cream-50 sm:text-xl">
                Maria's Gourmet
              </span>
              <span className="hidden text-[11px] tracking-wide text-gold-300 sm:block">Piabetá, Magé/RJ</span>
            </span>
          </Link>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <ThemeToggle />
          {state ? (
            <span
              className={cn(
                "hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold sm:inline-flex",
                state.isOpen ? "bg-leaf-500/20 text-emerald-200" : "bg-red-500/20 text-red-200",
              )}
            >
              <span className={cn("size-1.5 rounded-full", state.isOpen ? "bg-emerald-300" : "bg-red-300")} />
              {state.isOpen ? "Aberto agora" : "Fechado"}
            </span>
          ) : null}
          {showCart ? (
            <button
              type="button"
              onClick={openCart}
              className="relative inline-flex size-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-gold-500 text-sm font-bold text-wine-900 transition-colors hover:bg-gold-400 sm:w-auto sm:px-4"
              aria-label={`Abrir sacola com ${totalItems} ${totalItems === 1 ? "item" : "itens"}`}
            >
              <ShoppingBag className="size-4.5 sm:size-4" aria-hidden />
              <span className="hidden sm:inline">Sacola</span>
              {totalItems > 0 ? (
                <span className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-wine-800 px-1.5 text-[11px] leading-5 font-bold text-cream-50 ring-2 ring-gold-500 sm:static sm:ring-0">
                  {totalItems}
                </span>
              ) : null}
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
