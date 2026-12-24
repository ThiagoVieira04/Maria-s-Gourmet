import { cn } from "../lib/format";

export function Logo({ className, priority = false }: { className?: string; priority?: boolean }) {
  return (
    <img
      src="/brand/logo.webp"
      alt="Maria's Gourmet"
      width={96}
      height={96}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      className={cn("size-12 rounded-2xl object-cover shadow-sm ring-2 ring-gold-400/60", className)}
    />
  );
}
