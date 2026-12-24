import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect } from "react";
import type { AdminBootstrapResponse, AdminUser } from "../../shared/types";
import { getAdminSummary } from "../lib/api";

export const ADMIN_KEYS = {
  me: ["admin", "me"] as const,
  bootstrap: ["admin", "bootstrap"] as const,
  summary: ["admin", "summary"] as const,
  orders: (group: string, q: string) => ["admin", "orders", group, q] as const,
  order: (id: number) => ["admin", "order", id] as const,
};

export interface AdminContextValue {
  admin: AdminUser;
  bootstrap: AdminBootstrapResponse;
  refreshBootstrap: () => Promise<unknown>;
}

/** Contexto preenchido pelo AdminGate com o admin logado e os dados de configuração da loja. */
export const AdminContext = createContext<AdminContextValue | null>(null);

export function useAdminContext(): AdminContextValue {
  const context = useContext(AdminContext);
  if (!context) throw new Error("useAdminContext precisa estar dentro do painel administrativo.");
  return context;
}

/** Invalida os caches do painel depois de alterações. */
export function useAdminRefresh() {
  const queryClient = useQueryClient();
  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ADMIN_KEYS.bootstrap }),
      queryClient.invalidateQueries({ queryKey: ["admin", "orders"] }),
      queryClient.invalidateQueries({ queryKey: ADMIN_KEYS.summary }),
      queryClient.invalidateQueries({ queryKey: ["store"] }),
    ]);
  };
}

/** Query do resumo com atualização periódica. */
export function useAdminSummary() {
  return useQuery({
    queryKey: ADMIN_KEYS.summary,
    queryFn: getAdminSummary,
    refetchInterval: 12_000,
    refetchOnWindowFocus: true,
  });
}

/** Mantém o título da aba coerente com a seção do painel. */
export function useAdminTitle(title: string) {
  useEffect(() => {
    const previous = document.title;
    document.title = `${title} • Painel Maria's Gourmet`;
    return () => {
      document.title = previous;
    };
  }, [title]);
}
