import { Toaster } from "sonner";
import { useTheme } from "../lib/theme";

/** Toaster (Sonner) acompanhando o tema ativo do app. */
export function AppToaster() {
  const { isDark } = useTheme();
  return (
    <Toaster
      position="top-center"
      theme={isDark ? "dark" : "light"}
      richColors
      closeButton
      offset={88}
      mobileOffset={80}
      toastOptions={{
        style: { fontFamily: "var(--font-sans)" },
      }}
    />
  );
}
