import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";

const VLIBRAS_APP_URL = "https://vlibras.gov.br/app";
const VLIBRAS_SCRIPT_URL = "https://vlibras.gov.br/app/vlibras-plugin.js";

// Markup oficial do VLibras (atributos sem valor). Fica em uma string para o React não descartar os atributos customizados.
const VLIBRAS_MARKUP = `
<div vw class="enabled">
  <div vw-access-button class="active"></div>
  <div vw-plugin-wrapper>
    <div class="vw-plugin-top-wrapper"></div>
  </div>
</div>`;

// O widget oficial v7 mora em shadow DOM. Ajustes para: alvo de toque de 48px, botão no canto inferior
// (acima da barra fixa de sacola/checkout no celular) e jogador dentro da tela em telas baixas (paisagem).
const ACCESS_SHADOW_CSS = `
#vlibras-access {
  top: auto !important;
  bottom: calc(env(safe-area-inset-bottom, 0px) + 16px) !important;
  right: 12px !important;
  width: 48px !important;
  height: 48px !important;
  z-index: 1 !important;
}
#vlibras-access:hover,
#vlibras-access:has(#vlibras-button:focus-visible) {
  width: 200px !important;
}
#vlibras-button,
#vlibras-popup {
  height: 48px !important;
}
#vlibras-button {
  width: 48px !important;
}
@media (max-width: 1023px) {
  #vlibras-access {
    bottom: calc(env(safe-area-inset-bottom, 0px) + 88px) !important;
  }
}
`;

const APP_SHADOW_CSS = `
#vlibras-app {
  right: 8px !important;
  max-width: calc(100vw - 16px) !important;
}
@media (max-height: 520px) {
  #vlibras-app {
    top: 8px !important;
    translate: none !important;
    transform: scale(0.82) !important;
    transform-origin: top right !important;
  }
}
@media (max-height: 380px) {
  #vlibras-app {
    transform: scale(0.68) !important;
  }
}
`;

declare global {
  interface Window {
    VLibras?: {
      Widget: new (appUrl: string) => unknown;
    };
  }
}

let widgetCreated = false;

function injectShadowStyle(hostId: string, marker: string, css: string): boolean {
  const root = document.getElementById(hostId)?.shadowRoot;
  if (!root) return false;
  if (root.querySelector(`style[${marker}]`)) return true;
  const style = document.createElement("style");
  style.setAttribute(marker, "");
  style.textContent = css;
  root.appendChild(style);
  return true;
}

/** Aplica os ajustes visuais assim que os hosts do VLibras aparecem no DOM. */
function watchVlibrasHosts() {
  const apply = () => {
    injectShadowStyle("vlibras-access-wrapper", "data-mg-vlibras-access", ACCESS_SHADOW_CSS);
    injectShadowStyle("vlibras-app-root", "data-mg-vlibras-app", APP_SHADOW_CSS);
    // Os hosts são injetados direto no <body>, fora dos landmarks da página.
    // Marcá-los como região mantém o widget navegável por landmarks e acessível.
    const markLandmark = (id: string, label: string) => {
      const host = document.getElementById(id);
      if (!host) return;
      host.setAttribute("role", "region");
      host.setAttribute("aria-label", label);
    };
    markLandmark("vlibras-access-wrapper", "Acessibilidade em Libras (VLibras)");
    markLandmark("vlibras-app-root", "Player de Libras (VLibras)");
  };
  apply();
  const observer = new MutationObserver(apply);
  observer.observe(document.body, { childList: true });
  return () => observer.disconnect();
}

/**
 * Widget oficial de Libras (VLibras).
 * O script só é baixado depois que a página termina de carregar, para não competir com o cardápio.
 * O painel administrativo não exibe o widget e, nas páginas públicas, ele fica abaixo de modais e da sacola.
 */
export function VlibrasWidget() {
  const { pathname } = useLocation();
  const isAdmin = pathname.startsWith("/admin");
  const [scriptReady, setScriptReady] = useState(false);

  useEffect(() => {
    // No painel administrativo o script de terceiros nem é baixado/executado.
    if (isAdmin) return;
    let cancelled = false;

    const loadScript = () => {
      if (cancelled) return;
      if (window.VLibras) {
        setScriptReady(true);
        return;
      }
      const existing = document.querySelector<HTMLScriptElement>(`script[src="${VLIBRAS_SCRIPT_URL}"]`);
      if (existing) {
        existing.addEventListener("load", () => {
          if (!cancelled) setScriptReady(true);
        });
        return;
      }
      const script = document.createElement("script");
      script.src = VLIBRAS_SCRIPT_URL;
      script.async = true;
      script.addEventListener("load", () => {
        if (!cancelled) setScriptReady(true);
      });
      script.addEventListener("error", () => {
        // Sem internet ou bloqueado: tenta de novo na próxima navegação.
        script.remove();
      });
      document.body.appendChild(script);
    };

    let timer: number | undefined;
    if (document.readyState === "complete") {
      timer = window.setTimeout(loadScript, 500);
    } else {
      window.addEventListener("load", loadScript, { once: true });
    }

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      window.removeEventListener("load", loadScript);
    };
  }, [isAdmin]);

  useEffect(() => {
    if (!scriptReady || !window.VLibras) return;
    if (!widgetCreated) {
      try {
        widgetCreated = true;
        new window.VLibras.Widget(VLIBRAS_APP_URL);
      } catch {
        widgetCreated = false;
        return;
      }
    }
    return watchVlibrasHosts();
  }, [scriptReady]);

  useEffect(() => {
    // Os elementos do widget são injetados direto no <body>, fora da árvore do React.
    document.body.classList.toggle("mg-vlibras-oculto", isAdmin);
    return () => document.body.classList.remove("mg-vlibras-oculto");
  }, [isAdmin]);

  return (
    <div
      // Em painéis e páginas administrativas o widget fica oculto (e o script não é carregado).
      className={isAdmin ? "hidden" : undefined}
      data-mg-vlibras
      dangerouslySetInnerHTML={{ __html: VLIBRAS_MARKUP }}
    />
  );
}
