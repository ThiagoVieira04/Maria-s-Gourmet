import { Flame, Plus, Salad } from "lucide-react";
import type { ProductDto } from "../../shared/types";
import { cn, formatBRL } from "../lib/format";
import { Button } from "./ui";

export function ProductVisual({
  product,
  className,
  decorative = false,
}: {
  product: Pick<ProductDto, "imageUrl" | "name">;
  className?: string;
  decorative?: boolean;
}) {
  return (
    <div className={cn("relative overflow-hidden bg-surface-3", className)}>
      {product.imageUrl ? (
        <img
          src={product.imageUrl}
          alt={decorative ? "" : product.name}
          loading="lazy"
          decoding="async"
          className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
        />
      ) : (
        <div className="grid size-full place-items-center bg-gradient-to-br from-accent-soft to-surface-3 font-display text-2xl font-semibold text-brand-fg/50">
          {product.name.slice(0, 1)}
        </div>
      )}
    </div>
  );
}

/** Card do cardápio (lista compacta com foto à esquerda). */
export function ProductCard({ product, onSelect }: { product: ProductDto; onSelect: (product: ProductDto) => void }) {
  const basePrice = product.promoPriceCents ?? product.priceCents;
  const hasPromo = product.promoPriceCents !== null && product.promoPriceCents < product.priceCents;
  const hasRequiredOptions = product.optionGroups.some((group) => group.minSelected > 0);

  return (
    <article
      className={cn(
        "group relative flex min-w-0 gap-3.5 rounded-3xl border border-line bg-surface p-3 shadow-[var(--shadow-card)] transition-all duration-200 hover:-translate-y-0.5 hover:border-gold-400/60 hover:shadow-[var(--shadow-soft)] sm:gap-4 sm:p-4",
        !product.available && "opacity-80",
      )}
    >
      <button
        type="button"
        onClick={() => onSelect(product)}
        className="relative size-26 shrink-0 cursor-pointer overflow-hidden rounded-2xl sm:size-32"
      >
        <ProductVisual product={product} className="size-full" decorative />
        <span className="sr-only">Ver detalhes de {product.name}</span>
        {hasPromo ? (
          <span className="absolute top-2 left-2 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-cream-50">
            Promoção
          </span>
        ) : null}
        {!product.available ? (
          <span className="absolute inset-x-0 bottom-0 bg-wine-950/80 py-1 text-center text-[10px] font-bold tracking-wide text-cream-50 uppercase">
            Esgotou
          </span>
        ) : null}
      </button>

      <div className="flex min-w-0 flex-1 flex-col">
        <button type="button" onClick={() => onSelect(product)} className="inline-flex min-h-11 cursor-pointer items-center text-left">
          <h3 className="line-clamp-2 font-display text-[17px] leading-snug font-semibold text-heading sm:text-lg">
            {product.name}
          </h3>
        </button>
        <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-fg-soft">{product.description}</p>

        {product.includes ? (
          <p className="mt-2 flex max-w-full items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-1 text-[11px] leading-tight font-semibold text-success">
            <Salad className="size-3.5 shrink-0" aria-hidden />
            <span className="min-w-0 truncate">{product.includes}</span>
          </p>
        ) : null}

        {product.featured && product.includes ? (
          <p className="mt-1.5 inline-flex w-fit items-center gap-1 text-[11px] font-bold text-accent">
            <Flame className="size-3.5" /> Mais pedida
          </p>
        ) : null}

        <div className="mt-auto flex flex-wrap items-end justify-between gap-x-2 gap-y-2 pt-3">
          <div className="leading-tight">
            {hasPromo ? (
              <p className="text-xs text-fg-soft line-through">{formatBRL(product.priceCents)}</p>
            ) : null}
            <p className="inline-flex items-center rounded-xl bg-accent-soft px-2.5 py-1 font-display text-xl font-bold tracking-tight text-heading ring-1 ring-gold-400/45 transition-transform duration-200 group-hover:scale-105">
              {formatBRL(basePrice)}
            </p>
            {hasRequiredOptions ? <p className="mt-0.5 text-[11px] text-fg-soft">a partir de</p> : null}
          </div>
          <Button
            size="sm"
            variant={product.available ? "primary" : "soft"}
            onClick={() => onSelect(product)}
            aria-label={product.available ? `Adicionar ${product.name} à sacola` : `${product.name} indisponível`}
            className="w-full rounded-full min-[400px]:w-auto"
          >
            {product.available ? (
              <>
                <Plus className="size-4" /> Adicionar
              </>
            ) : (
              "Indisponível"
            )}
          </Button>
        </div>
      </div>
    </article>
  );
}

/** Card de destaque (foto grande em cima) usado na home. */
export function FeaturedCard({ product, onSelect }: { product: ProductDto; onSelect: (product: ProductDto) => void }) {
  const basePrice = product.promoPriceCents ?? product.priceCents;
  return (
    <article className="group flex flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-[var(--shadow-card)] transition-all duration-200 hover:-translate-y-1 hover:border-gold-400/60 hover:shadow-[var(--shadow-soft)]">
      <button type="button" onClick={() => onSelect(product)} className="relative aspect-[4/3] cursor-pointer overflow-hidden">
        <ProductVisual product={product} className="size-full" decorative />
        <span className="sr-only">Ver detalhes de {product.name}</span>
        <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-gold-500 px-2.5 py-1 text-[11px] font-extrabold text-wine-900 shadow-sm">
          <Flame className="size-3.5" /> Destaque
        </span>
        {!product.available ? (
          <span className="absolute inset-0 grid place-items-center bg-wine-950/60 font-display text-xl font-semibold text-cream-50">
            Indisponível hoje
          </span>
        ) : null}
      </button>
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <h3 className="font-display text-xl leading-snug font-semibold text-heading">{product.name}</h3>
        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-fg-soft">{product.description}</p>
        {product.includes ? (
          <p className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-1 text-[11px] font-semibold text-success">
            <Salad className="size-3.5" /> {product.includes}
          </p>
        ) : null}
        <div className="mt-4 flex items-center justify-between gap-3 pt-1">
          <p className="price-pill-pulse inline-flex items-center rounded-xl bg-accent-soft px-3 py-1 font-display text-2xl font-bold tracking-tight text-heading ring-1 ring-gold-400/50">
            {formatBRL(basePrice)}
          </p>
          <Button
            size="sm"
            variant="primary"
            className="rounded-full"
            onClick={() => onSelect(product)}
            aria-label={`Pedir ${product.name}`}
          >
            <Plus className="size-4" /> Pedir
          </Button>
        </div>
      </div>
    </article>
  );
}
