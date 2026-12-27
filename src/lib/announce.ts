/**
 * Região viva (aria-live) única para avisos curtos que leitores de tela devem anunciar
 * sem mover o foco — por exemplo, "item adicionado à sacola" ou "3 resultados encontrados".
 */

let region: HTMLElement | null = null;
let clearTimer: number | undefined;

function ensureRegion(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  if (region && document.body.contains(region)) return region;

  region = document.getElementById("mg-announcer");
  if (!region) {
    region = document.createElement("div");
    region.id = "mg-announcer";
    region.className = "sr-only";
    region.setAttribute("role", "status");
    region.setAttribute("aria-live", "polite");
    region.setAttribute("aria-atomic", "true");
    document.body.appendChild(region);
  }
  return region;
}

export function announce(message: string) {
  const element = ensureRegion();
  if (!element) return;

  window.clearTimeout(clearTimer);
  // Limpar antes de escrever garante que a mesma mensagem repetida seja anunciada de novo.
  element.textContent = "";
  clearTimer = window.setTimeout(() => {
    element.textContent = message;
  }, 60);
}
