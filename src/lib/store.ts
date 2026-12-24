import { useQuery } from "@tanstack/react-query";
import { getStore } from "./api";

export const STORE_QUERY_KEY = ["store"] as const;

export function useStore() {
  return useQuery({
    queryKey: STORE_QUERY_KEY,
    queryFn: getStore,
    staleTime: 15_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}
