import { lazy, Suspense, useEffect, useRef } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { AdminGate } from "./admin/AdminGate";
import { PageLoader } from "./components/ui";
import { VlibrasWidget } from "./components/VlibrasWidget";
import { HomePage } from "./pages/HomePage";
import { MenuPage } from "./pages/MenuPage";

// Páginas menos visitadas (checkout, acompanhamento e painel) entram sob demanda para o cardápio abrir mais rápido no celular.
const CheckoutPage = lazy(() => import("./pages/CheckoutPage").then((module) => ({ default: module.CheckoutPage })));
const OrderPage = lazy(() => import("./pages/OrderPage").then((module) => ({ default: module.OrderPage })));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage").then((module) => ({ default: module.NotFoundPage })));
const AdminLoginPage = lazy(() => import("./admin/AdminLoginPage").then((module) => ({ default: module.AdminLoginPage })));
const AdminSummaryPage = lazy(() => import("./admin/AdminSummaryPage").then((module) => ({ default: module.AdminSummaryPage })));
const AdminOrdersPage = lazy(() => import("./admin/AdminOrdersPage").then((module) => ({ default: module.AdminOrdersPage })));
const AdminMenuPage = lazy(() => import("./admin/AdminMenuPage").then((module) => ({ default: module.AdminMenuPage })));
const AdminDeliveryPage = lazy(() => import("./admin/AdminDeliveryPage").then((module) => ({ default: module.AdminDeliveryPage })));
const AdminSettingsPage = lazy(() => import("./admin/AdminSettingsPage").then((module) => ({ default: module.AdminSettingsPage })));

/**
 * Efeitos de navegação: rola para o topo ao trocar de rota (mantém a rolagem quando há âncora,
 * ex.: /cardapio#quentinhas) e leva o foco para o conteúdo principal, como esperado por quem
 * navega com teclado ou leitor de tela. No carregamento inicial o foco não é roubado.
 */
function RouteEffects() {
  const { pathname, hash } = useLocation();
  const initialPath = useRef(pathname);

  useEffect(() => {
    if (hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname, hash]);

  useEffect(() => {
    if (initialPath.current === pathname) return;
    let cancelled = false;
    let attempts = 0;

    const focusMain = () => {
      if (cancelled) return;
      const main = document.getElementById("conteudo");
      if (main) {
        main.focus({ preventScroll: true });
        return;
      }
      // Páginas sob demanda (lazy) podem ainda estar carregando: tenta de novo por até ~1s.
      if (attempts++ < 20) window.setTimeout(focusMain, 50);
    };

    const timer = window.setTimeout(focusMain, 30);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pathname]);

  return null;
}

export default function App() {
  return (
    <>
      <RouteEffects />
      <VlibrasWidget />
      <Suspense
        fallback={
          <div className="min-h-dvh bg-page">
            <PageLoader label="Carregando..." />
          </div>
        }
      >
        <Routes>
          {/* Loja */}
          <Route path="/" element={<HomePage />} />
          <Route path="/cardapio" element={<MenuPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/pedido/:token" element={<OrderPage />} />

          {/* Painel administrativo */}
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/admin" element={<AdminGate />}>
            <Route index element={<AdminSummaryPage />} />
            <Route path="pedidos" element={<AdminOrdersPage />} />
            <Route path="cardapio" element={<AdminMenuPage />} />
            <Route path="entrega" element={<AdminDeliveryPage />} />
            <Route path="configuracoes" element={<AdminSettingsPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </>
  );
}
