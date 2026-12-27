import { Monitor, Moon, Sun } from "lucide-react";
import { toast } from "sonner";
import { cn } from "../lib/format";
import { useTheme, type ThemePreference } from "../lib/theme";

const LABELS: Record<ThemePreference, string> = {
  claro: "claro",
  escuro: "escuro",
  sistema: "sistema",
};

const RING: ThemePreference[] = ["sistema", "escuro", "claro"];

/**
 * Botão que alterna o tema em ciclo: sistema → escuro → claro → sistema.
 * Foi pensado para ficar sobre superfícies vinho (header da loja e painel), por isso
 * usa as cores cruas `cream`/`gold` — que permanecem as mesmas no tema escuro.
 */
export function ThemeToggle({ className, showLabel = false }: { className?: string; showLabel?: boolean }) {
  const { preference, setPreference } = useTheme();
  const next = RING[(RING.indexOf(preference) + 1) % RING.length];
  const Icon = preference === "claro" ? Sun : preference === "escuro" ? Moon : Monitor;

  function handleClick() {
    setPreference(next);
    toast.info(`Tema ${LABELS[next]} ativado`, { duration: 1600 });
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={`Tema ${LABELS[preference]}. Alternar para tema ${LABELS[next]}`}
      title={`Tema ${LABELS[preference]} — alternar para ${LABELS[next]}`}
      className={cn(
        "inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full text-cream-100 transition-colors hover:bg-cream-50/10 hover:text-cream-50",
        showLabel ? "px-3 text-xs font-semibold" : "w-11",
        className,
      )}
    >
      <Icon className="size-4.5 shrink-0" aria-hidden />
      {showLabel ? <span className="capitalize">Tema {LABELS[preference]}</span> : null}
    </button>
  );
}
