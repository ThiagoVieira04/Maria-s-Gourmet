/**
 * As imagens versionadas em /images têm uma variante .webp gerada pelo pipeline
 * de assets (npm run assets / npm run assets:real). Retorna null para URLs
 * externas ou uploads, que não possuem variante conhecida.
 */
export function webpVariant(url: string | null | undefined): string | null {
  if (!url || !url.startsWith("/images/") || !/\.jpe?g$/i.test(url)) return null;
  return url.replace(/\.jpe?g$/i, ".webp");
}
