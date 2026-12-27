import { useEffect } from "react";

/** Atualiza o título da aba do navegador conforme a rota/página atual. */
export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = title;
  }, [title]);
}
