import { ArrowRight, Salad } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

interface SaladaCard {
  slug: string;
  name: string;
  description: string;
}

const SALADAS: SaladaCard[] = [
  {
    slug: "beterraba-com-cenoura",
    name: "Beterraba, Cebola e Ovo Cozido",
    description: "Beterraba, cebola e ovo cozido.",
  },
  {
    slug: "cenoura-com-ovo",
    name: "Cenoura, Vagem e Ovo Cozido",
    description: "Cenoura, vagem e ovo cozido.",
  },
  {
    slug: "cenoura-com-vagem-chuchu-e-ovo",
    name: "Cenoura, Chuchu e Ovo Cozido",
    description: "Cenoura, chuchu e ovo cozido.",
  },
  {
    slug: "grao-de-bico",
    name: "Grão-de-Bico com Azeitona e Pimenta Biquinho",
    description: "Grão-de-bico, azeitona e pimenta biquinho.",
  },
];

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return reduced;
}

/**
 * Vídeo mudo e em loop da salada. Só toca quando aparece na tela (economiza dados e bateria)
 * e vira uma imagem estática para quem prefere menos movimento.
 */
function SaladaVideo({ salad, reducedMotion }: { salad: SaladaCard; reducedMotion: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const poster = `/videos/saladas/${salad.slug}.jpg`;
  const src = `/videos/saladas/${salad.slug}.mp4`;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || reducedMotion || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) void video.play().catch(() => undefined);
          else video.pause();
        }
      },
      { threshold: 0.25 },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, [reducedMotion]);

  if (reducedMotion) {
    return <img src={poster} alt="" aria-hidden="true" loading="lazy" decoding="async" className="size-full object-cover" />;
  }

  return (
    <video
      ref={videoRef}
      src={src}
      poster={poster}
      autoPlay
      muted
      loop
      playsInline
      preload="metadata"
      disablePictureInPicture
      tabIndex={-1}
      aria-hidden="true"
      className="pointer-events-none size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
    />
  );
}

export function SaladaGratisSection() {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <section
      id="salada-gratis"
      aria-labelledby="salada-gratis-titulo"
      className="mx-auto max-w-6xl scroll-mt-24 px-5 pb-16 sm:px-6 lg:px-8 lg:pb-20"
    >
      <div className="pattern-wine relative overflow-hidden rounded-[2rem] px-5 py-10 text-cream-50 shadow-[var(--shadow-soft)] sm:px-8 sm:py-12 lg:px-10">
        <div className="pattern-dots pointer-events-none absolute inset-0 opacity-25" aria-hidden />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-2 text-xs font-bold tracking-[0.22em] text-gold-300 uppercase">Por conta da casa</p>
            <h2 id="salada-gratis-titulo" className="text-balance font-display text-3xl font-semibold sm:text-4xl">
              Salada grátis em toda quentinha
            </h2>
            <p className="mt-3 max-w-2xl text-pretty text-[15px] leading-relaxed text-cream-100">
              Toda quentinha da Maria's Gourmet acompanha uma salada à parte, sem pagar nada a mais. Estas são as saladas que
              preparamos com carinho na nossa cozinha:
            </p>
          </div>
          <span className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full border border-gold-300/50 bg-gold-500/15 px-3.5 py-1.5 text-xs font-bold text-gold-300">
            <Salad className="size-3.5" aria-hidden /> Incluída em todas as quentinhas
          </span>
        </div>

        <ul className="relative mt-8 grid grid-cols-2 gap-3.5 sm:gap-5 lg:grid-cols-4">
          {SALADAS.map((salad) => (
            <li
              key={salad.slug}
              className="group flex flex-col overflow-hidden rounded-3xl border border-cream-50/15 bg-surface shadow-[var(--shadow-card)] transition-all duration-200 hover:-translate-y-1 hover:border-gold-400/70 hover:shadow-[var(--shadow-soft)]"
            >
              <div className="relative aspect-[4/5] overflow-hidden bg-surface-3">
                <SaladaVideo salad={salad} reducedMotion={reducedMotion} />
                <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-gold-500 px-2.5 py-1 text-[11px] font-extrabold text-wine-900 shadow-sm">
                  <Salad className="size-3.5" aria-hidden /> Grátis
                </span>
                <div
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-wine-950/45 to-transparent"
                  aria-hidden
                />
              </div>
              <div className="flex flex-1 flex-col p-3.5 sm:p-4">
                <h3 className="font-display text-base leading-snug font-semibold text-heading sm:text-lg">{salad.name}</h3>
                <p className="mt-1 text-xs leading-relaxed text-fg-soft sm:text-[13px]">{salad.description}</p>
              </div>
            </li>
          ))}
        </ul>

        <div className="relative mt-6 flex flex-col gap-3 text-sm text-cream-100 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 sm:items-center">
            <Salad className="mt-0.5 size-4 shrink-0 text-gold-300 sm:mt-0" aria-hidden />
            <span>
              Não quer salada? É só escrever <strong className="font-bold text-cream-50">“sem salada”</strong> na observação do
              pedido.
            </span>
          </p>
          <Link
            to="/cardapio"
            className="inline-flex min-h-11 w-fit shrink-0 items-center gap-1.5 rounded-full bg-gold-500 px-4 text-sm font-extrabold text-wine-900 transition-colors hover:bg-gold-400"
          >
            Montar minha quentinha <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}
