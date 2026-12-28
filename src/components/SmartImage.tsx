import { webpVariant } from "../lib/images";

/**
 * Imagem com fonte WebP automática para arquivos internos de /images,
 * mantendo o JPG como fallback. URLs externas e uploads seguem como <img> comum.
 */
export function SmartImage({
  src,
  alt,
  className,
  width,
  height,
  loading,
  decoding = "async",
  fetchPriority,
}: {
  src: string;
  alt: string;
  className?: string;
  width?: number;
  height?: number;
  loading?: "lazy" | "eager";
  decoding?: "async" | "sync" | "auto";
  fetchPriority?: "high" | "low" | "auto";
}) {
  const img = (
    <img
      src={src}
      alt={alt}
      className={className}
      width={width}
      height={height}
      loading={loading}
      decoding={decoding}
      fetchPriority={fetchPriority}
    />
  );
  const webp = webpVariant(src);
  if (!webp) return img;

  return (
    <picture className="contents">
      <source srcSet={webp} type="image/webp" />
      {img}
    </picture>
  );
}
