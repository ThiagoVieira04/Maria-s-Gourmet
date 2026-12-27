import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bike,
  ClipboardList,
  ExternalLink,
  Info,
  LayoutDashboard,
  LogOut,
  Menu as MenuIcon,
  Settings,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import type { AdminUser } from "../../shared/types";
import { Logo } from "../components/Logo";
import { ThemeToggle } from "../components/ThemeToggle";
import { ErrorState, PageLoader, SkipLink } from "../components/ui";
import { getAdminBootstrap, getMe, logoutAdmin } from "../lib/api";
import { cn } from "../lib/format";
import { ADMIN_KEYS, AdminContext } from "./admin-context";

const NAV_ITEMS = [
  { to: "/admin", label: "Resumo", icon: LayoutDashboard, end: true },
  { to: "/admin/pedidos", label: "Pedidos", icon: ClipboardList },
  { to: "/admin/cardapio", label: "Cardápio", icon: UtensilsCrossed },
  { to: "/admin/entrega", label: "Entrega", icon: Bike },
  { to: "/admin/configuracoes", label: "Configurações", icon: Settings },
];

export function AdminGate() {
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const meQuery = useQuery<{ admin: AdminUser } | null>({
    queryKey: ADMIN_KEYS.me,
    queryFn: getMe,
    retry: false,
    staleTime: 60_000,
  });

  const admin = meQuery.data?.admin ?? null;

  const bootstrapQuery = useQuery({
    queryKey: ADMIN_KEYS.bootstrap,
    queryFn: getAdminBootstrap,
    enabled: Boolean(admin),
    retry: false,
  });

  // Sessão expirada durante o uso: volta para o login preservando a rota.
  useEffect(() => {
    const handleUnauthorized = () => {
      queryClient.setQueryData(ADMIN_KEYS.me, null);
    };
    window.addEventListener("mg:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("mg:unauthorized", handleUnauthorized);
  }, [queryClient]);

  async function handleLogout() {
    try {
      await logoutAdmin();
    } catch {
      // Mesmo se falhar a chamada, limpamos a sessão local.
    }
    queryClient.setQueryData(ADMIN_KEYS.me, null);
    queryClient.removeQueries({ queryKey: ADMIN_KEYS.bootstrap });
    queryClient.removeQueries({ queryKey: ["admin", "orders"] });
    queryClient.removeQueries({ queryKey: ADMIN_KEYS.summary });
    toast.success("Você saiu do painel com segurança.");
    navigate("/admin/login", { replace: true });
  }

  if (meQuery.isLoading) return <PageLoader label="Verificando seu acesso..." />;

  if (!admin) {
    return <Navigate to="/admin/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }

  if (bootstrapQuery.isLoading) return <PageLoader label="Carregando o painel..." />;

  if (bootstrapQuery.isError || !bootstrapQuery.data) {
    return (
      <div className="min-h-dvh bg-page">
        <SkipLink />
        <main id="conteudo" tabIndex={-1} className="grid min-h-dvh place-items-center focus:outline-none">
          <ErrorState
            titleAs="h1"
            title="Não conseguimos abrir o painel"
            message="Ocorreu um erro ao carregar os dados da loja. Tente novamente."
            onRetry={() => void bootstrapQuery.refetch()}
          />
        </main>
      </div>
    );
  }

  const bootstrap = bootstrapQuery.data;

  return (
    <AdminContext.Provider value={{ admin, bootstrap, refreshBootstrap: () => bootstrapQuery.refetch() }}>
      <SkipLink />
      <div className="min-h-dvh bg-page lg:pl-64">
        {/* Sidebar desktop */}
        <aside className="pattern-wine fixed inset-y-0 left-0 z-40 hidden w-64 flex-col text-cream-100 lg:flex">
          <div className="border-b border-cream-50/10 px-5 py-5">
            <Link to="/admin" className="flex items-center gap-3">
              <Logo className="size-11 rounded-xl" priority />
              <span>
                <span className="block font-display text-lg leading-tight font-semibold text-cream-50">Maria's Gourmet</span>
                <span className="text-[11px] font-bold tracking-[0.18em] text-gold-300 uppercase">Painel da loja</span>
              </span>
            </Link>
          </div>

          <nav className="flex-1 space-y-1 px-3 py-5" aria-label="Navegação do painel">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    "flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors",
                    isActive ? "bg-gold-500 text-wine-900 shadow-sm" : "text-cream-100/80 hover:bg-cream-50/10 hover:text-cream-50",
                  )
                }
              >
                <item.icon className="size-4.5" />
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="border-t border-cream-50/10 px-4 py-4">
            <p className="truncate text-sm font-bold text-cream-50">{admin.name}</p>
            <p className="truncate text-xs text-cream-100/85">{admin.email}</p>
            <div className="mt-3 grid gap-2">
              <ThemeToggle showLabel className="h-11 justify-start rounded-xl px-2 hover:bg-cream-50/10" />
              <Link
                to="/"
                target="_blank"
                rel="noreferrer"
                className="flex min-h-11 items-center gap-2 rounded-xl px-2 text-xs font-semibold text-gold-300 transition-colors hover:bg-cream-50/10"
              >
                <ExternalLink className="size-3.5" /> Ver loja como cliente
              </Link>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-2 text-left text-xs font-semibold text-cream-100/90 transition-colors hover:bg-cream-50/10 hover:text-cream-50"
              >
                <LogOut className="size-3.5" /> Sair do painel
              </button>
            </div>
          </div>
        </aside>

        {/* Topo mobile */}
        <header className="sticky top-0 z-40 border-b border-gold-500/15 bg-wine-900 text-cream-50 lg:hidden">
          <div className="flex h-15 items-center justify-between gap-3 px-4">
            <Link to="/admin" onClick={() => setMobileNavOpen(false)} className="flex items-center gap-2.5">
              <Logo className="size-9 rounded-xl" priority />
              <span>
                <span className="block font-display text-base leading-tight font-semibold">Maria's Gourmet</span>
                <span className="text-[10px] font-bold tracking-[0.18em] text-gold-300 uppercase">Painel da loja</span>
              </span>
            </Link>
            <div className="flex items-center gap-1">
              <ThemeToggle />
              <button
                type="button"
                onClick={() => setMobileNavOpen((open) => !open)}
                aria-label={mobileNavOpen ? "Fechar menu do painel" : "Abrir menu do painel"}
                aria-expanded={mobileNavOpen}
                aria-controls="menu-painel-mobile"
                className="grid size-11 cursor-pointer place-items-center rounded-full bg-cream-50/10 text-cream-50"
              >
                {mobileNavOpen ? <X className="size-5" /> : <MenuIcon className="size-5" />}
              </button>
            </div>
          </div>
          {mobileNavOpen ? (
            <div id="menu-painel-mobile" className="border-t border-cream-50/10 px-4 py-3">
              <nav className="grid grid-cols-2 gap-2" aria-label="Navegação do painel">
                {NAV_ITEMS.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileNavOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        "flex min-h-11 items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold",
                        isActive ? "bg-gold-500 text-wine-900" : "bg-cream-50/8 text-cream-100",
                      )
                    }
                  >
                    <item.icon className="size-4" /> {item.label}
                  </NavLink>
                ))}
              </nav>
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-cream-50/10 pt-3">
                <Link
                  to="/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-gold-300"
                >
                  <ExternalLink className="size-3.5" /> Ver loja
                </Link>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-xs font-semibold text-cream-100/80"
                >
                  <LogOut className="size-3.5" /> Sair
                </button>
              </div>
            </div>
          ) : null}
        </header>

        {/* Abas fixas mobile (acesso rápido) */}
        <nav
          aria-label="Seções do painel"
          className="no-scrollbar sticky top-15 z-30 flex gap-1.5 overflow-x-auto border-b border-line bg-page/95 px-4 py-2.5 backdrop-blur-md lg:hidden"
        >
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold whitespace-nowrap transition-colors",
                  isActive ? "border-primary bg-primary text-cream-50" : "border-line bg-surface text-brand-fg",
                )
              }
            >
              <item.icon className="size-3.5" /> {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Conteúdo */}
        <main id="conteudo" tabIndex={-1} className="mx-auto max-w-6xl px-4 py-5 focus:outline-none sm:px-6 sm:py-7 lg:px-8">
          {bootstrap.settings.demoData ? (
            <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-gold-400/50 bg-accent-soft/70 px-4 py-3 text-xs leading-relaxed text-accent-strong sm:text-[13px]">
              <Info className="mt-0.5 size-4 shrink-0" />
              <p>
                <strong className="font-bold">Dados de exemplo ativos.</strong> Cardápio, preços e bairros são uma amostra inicial.
                WhatsApp, endereço completo, horários, taxas e fotos reais ainda precisam ser confirmados em{" "}
                <Link to="/admin/configuracoes" className="font-bold underline underline-offset-2">
                  Configurações
                </Link>{" "}
                e{" "}
                <Link to="/admin/entrega" className="font-bold underline underline-offset-2">
                  Entrega
                </Link>
                . Desative este aviso quando terminar.
              </p>
            </div>
          ) : null}
          <Outlet />
        </main>
      </div>

    </AdminContext.Provider>
  );
}
