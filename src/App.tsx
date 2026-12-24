import { lazy, Suspense, useEffect } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { AdminGate } from "./admin/AdminGate";
import { PageLoader } from "./components/ui";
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

/** Rola para o topo ao trocar de rota (mantém a rolagem quando há âncora, ex.: /cardapio#quentinhas). */
function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname, hash]);

  return null;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Suspense
        fallback={
          <div className="min-h-dvh bg-cream-50">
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
