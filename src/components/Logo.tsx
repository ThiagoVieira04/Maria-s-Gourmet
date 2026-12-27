import { cn } from "../lib/format";

export function Logo({
  className,
  priority = false,
  animated = false,
  alt = "",
}: {
  className?: string;
  priority?: boolean;
  animated?: boolean;
  /** Texto alternativo; por padrão é decorativo, pois o nome da loja aparece ao lado. */
  alt?: string;
}) {
  return (
    <span
      className={cn(
        "relative inline-grid size-12 shrink-0 place-items-center overflow-hidden rounded-2xl bg-wine-900 shadow-sm ring-2 ring-gold-400/60",
        animated && "logo-animated",
        className,
      )}
    >
      <img
        src="/brand/logo.webp"
        alt={alt}
        width={96}
        height={96}
        loading={priority || animated ? "eager" : "lazy"}
        decoding="async"
        className="size-full object-cover"
      />
      {animated ? <span aria-hidden="true" className="logo-shine" /> : null}
    </span>
  );
}
