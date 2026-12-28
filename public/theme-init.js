/* global window, document */
// Aplica o tema salvo (claro/escuro) antes da primeira pintura para evitar piscar na cor errada.
// Fica em arquivo externo para funcionar com a CSP `script-src 'self'` (sem script inline).
(function () {
  try {
    var dark = window.localStorage.getItem("mg-theme") === "escuro";
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
  } catch {
    /* sem acesso ao localStorage: segue o tema claro padrão */
  }
})();
