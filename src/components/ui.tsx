import * as Dialog from "@radix-ui/react-dialog";
import { Loader2, X } from "lucide-react";
import {
  createContext,
  forwardRef,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  type AriaAttributes,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { cn } from "../lib/format";

/* --------------------------------- Botão --------------------------------- */

type ButtonVariant = "primary" | "gold" | "outline" | "ghost" | "danger" | "soft" | "success";
type ButtonSize = "sm" | "md" | "lg" | "icon";

const buttonVariants: Record<ButtonVariant, string> = {
  primary: "bg-primary text-cream-50 hover:bg-primary-hover active:bg-primary-active shadow-sm",
  gold: "bg-gold-500 text-wine-900 hover:bg-gold-400 active:bg-gold-600 shadow-sm font-bold",
  outline: "border border-line-strong bg-surface/70 text-brand-fg hover:bg-primary hover:text-cream-50",
  ghost: "text-fg hover:bg-primary-soft",
  danger: "bg-red-600 text-white hover:bg-red-700",
  soft: "bg-primary-soft text-brand-fg hover:bg-primary-soft-hover",
  success: "bg-leaf-500 text-white hover:bg-leaf-600",
};

const buttonSizes: Record<ButtonSize, string> = {
  sm: "h-11 px-4 text-sm gap-1.5 rounded-xl",
  md: "h-11 px-5 text-sm gap-2 rounded-xl",
  lg: "h-13 px-6 text-base gap-2.5 rounded-2xl",
  icon: "size-11 rounded-xl",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = "primary", size = "md", loading = false, disabled, children, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cn(
        "inline-flex cursor-pointer items-center justify-center font-semibold whitespace-nowrap transition-all duration-150 select-none disabled:cursor-not-allowed disabled:opacity-55",
        buttonVariants[variant],
        buttonSizes[size],
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
});

/* -------------------------------- Formulário ------------------------------ */

interface FieldContextValue {
  inputId?: string;
  errorId?: string;
  hintId?: string;
  invalid: boolean;
  required: boolean;
}

const FieldContext = createContext<FieldContextValue | null>(null);

/** Liga o campo ao rótulo, à mensagem de erro e à dica do `Field` mais próximo. */
function useFieldAria(props: { id?: string } & Pick<AriaAttributes, "aria-describedby" | "aria-invalid" | "aria-required">) {
  const field = useContext(FieldContext);
  if (!field) return {};
  const describedBy = [props["aria-describedby"], field.errorId, field.hintId].filter(Boolean).join(" ") || undefined;
  return {
    id: props.id ?? field.inputId,
    "aria-invalid": props["aria-invalid"] ?? (field.invalid ? true : undefined),
    "aria-describedby": describedBy,
    "aria-required": props["aria-required"] ?? (field.required ? true : undefined),
  };
}

export function Field({
  label,
  htmlFor,
  error,
  hint,
  required,
  children,
  className,
}: {
  label?: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const reactId = useId();
  const baseId = htmlFor ?? reactId;
  const errorId = error ? `${baseId}-error` : undefined;
  const hintId = !error && hint ? `${baseId}-hint` : undefined;

  return (
    <FieldContext.Provider
      value={{
        inputId: baseId,
        errorId,
        hintId,
        invalid: Boolean(error),
        required: Boolean(required),
      }}
    >
      <div className={cn("space-y-1.5", className)}>
        {label ? (
          <label htmlFor={baseId} className="block text-sm font-semibold text-fg">
            {label}
            {required ? (
              <span className="text-brand-fg" aria-hidden>
                {" "}
                *
              </span>
            ) : null}
          </label>
        ) : null}
        {children}
        {error ? (
          <p id={errorId} role="alert" className="text-xs font-semibold text-danger">
            {error}
          </p>
        ) : hint ? (
          <p id={hintId} className="text-xs leading-relaxed text-fg-soft">
            {hint}
          </p>
        ) : null}
      </div>
    </FieldContext.Provider>
  );
}

const fieldBase =
  "w-full rounded-xl border border-line bg-surface px-3.5 text-[15px] text-fg placeholder:text-fg-soft/85 shadow-[inset_0_1px_2px_rgb(42_7_11/0.04)] transition-colors focus:border-gold-500 focus:ring-2 focus:ring-gold-400/35 focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-fg-soft aria-invalid:border-danger aria-invalid:focus:border-danger aria-invalid:focus:ring-danger/30";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...props },
  ref,
) {
  const fieldAria = useFieldAria(props);
  return <input ref={ref} className={cn(fieldBase, "h-11", className)} {...props} {...fieldAria} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea(
  { className, rows = 3, ...props },
  ref,
) {
  const fieldAria = useFieldAria(props);
  return <textarea ref={ref} rows={rows} className={cn(fieldBase, "resize-y py-2.5 leading-relaxed", className)} {...props} {...fieldAria} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, children, ...props },
  ref,
) {
  const fieldAria = useFieldAria(props);
  return (
    <select ref={ref} className={cn(fieldBase, "h-11 cursor-pointer pr-9", className)} {...props} {...fieldAria}>
      {children}
    </select>
  );
});

/* ---------------------------------- Toggle -------------------------------- */

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <label className={cn("flex cursor-pointer items-start justify-between gap-4", disabled && "cursor-not-allowed opacity-60")}>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-fg">{label}</span>
        {description ? <span className="mt-0.5 block text-xs leading-relaxed text-fg-soft">{description}</span> : null}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors after:absolute after:-inset-2.5 after:content-['']",
          checked ? "bg-leaf-500" : "bg-primary-soft-hover",
        )}
      >
        <span
          className={cn(
            "inline-block size-5 transform rounded-full bg-surface shadow-sm transition-transform",
            checked ? "translate-x-[22px]" : "translate-x-0.5",
          )}
        />
      </button>
    </label>
  );
}

/* ---------------------------------- Badge --------------------------------- */

export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] leading-none font-bold tracking-wide ring-1 ring-inset",
        className ?? "bg-surface-3 text-fg-soft ring-line",
      )}
    >
      {children}
    </span>
  );
}

/* ---------------------------------- Modal --------------------------------- */

/**
 * Devolve o foco ao elemento que abriu o diálogo quando ele fecha.
 * Radix só restaura o foco sozinho quando existe um `Dialog.Trigger`; como os
 * modais do app são abertos por botões comuns, fazemos isso manualmente.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function useFocusReturn(active: boolean) {
  const openerRef = useRef<HTMLElement | null>(null);

  // useLayoutEffect roda antes dos efeitos passivos do Radix (que focam o diálogo),
  // então o elemento ativo neste ponto ainda é o botão que abriu o modal.
  useLayoutEffect(() => {
    if (!active) return;
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      const opener = openerRef.current;
      openerRef.current = null;
      if (!opener) return;
      window.requestAnimationFrame(() => {
        if (!opener.isConnected) return;
        // Se outro diálogo abriu em seguida, não rouba o foco dele.
        if (document.querySelector('[role="dialog"]')) return;
        opener.focus({ preventScroll: true });
      });
    };
  }, [active]);
}

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  size = "md",
  side = "center",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  side?: "center" | "right";
}) {
  const maxWidth = { sm: "sm:max-w-md", md: "sm:max-w-lg", lg: "sm:max-w-2xl", xl: "sm:max-w-4xl" }[size];
  useFocusReturn(open);

  if (side === "right") {
    return (
      <Dialog.Root open={open} onOpenChange={onOpenChange}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-wine-950/55 backdrop-blur-[2px] data-[state=open]:animate-fade-in" />
          <Dialog.Content
            {...(description ? {} : { "aria-describedby": undefined })}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-full flex-col bg-surface shadow-2xl outline-none data-[state=open]:animate-[slide-in-right_0.28s_cubic-bezier(0.22,1,0.36,1)] sm:max-w-xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <Dialog.Title className="font-display text-xl font-semibold text-heading">{title}</Dialog.Title>
                {description ? (
                  <Dialog.Description className="mt-0.5 text-sm text-fg-soft">{description}</Dialog.Description>
                ) : null}
              </div>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Fechar"
                  className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-primary-soft text-brand-fg transition-colors hover:bg-primary-soft-hover"
                >
                  <X className="size-5" />
                </button>
              </Dialog.Close>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
            {footer ? <div className="border-t border-line bg-surface px-5 py-4 sm:px-6">{footer}</div> : null}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-wine-950/55 backdrop-blur-[2px] data-[state=open]:animate-fade-in" />
        <Dialog.Content
          className={cn(
            "fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-surface shadow-2xl outline-none data-[state=open]:animate-slide-up sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[90dvh] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl",
            maxWidth,
          )}
          {...(description ? {} : { "aria-describedby": undefined })}
        >
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <Dialog.Title className="font-display text-xl font-semibold text-heading">{title}</Dialog.Title>
              {description ? <Dialog.Description className="mt-0.5 text-sm text-fg-soft">{description}</Dialog.Description> : null}
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Fechar"
                className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-primary-soft text-brand-fg transition-colors hover:bg-primary-soft-hover"
              >
                <X className="size-5" />
              </button>
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
          {footer ? <div className="border-t border-line bg-surface px-5 py-4 safe-bottom">{footer}</div> : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/* ------------------------------- Utilitários ------------------------------ */

/** Link "Pular para o conteúdo" — visível apenas ao receber foco pelo teclado. */
export function SkipLink() {
  return (
    <a
      href="#conteudo"
      onClick={(event) => {
        event.preventDefault();
        const main = document.getElementById("conteudo");
        if (!main) return;
        main.focus({ preventScroll: true });
        main.scrollIntoView({ block: "start" });
      }}
      className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-xl focus:bg-gold-500 focus:px-4 focus:py-2.5 focus:text-sm focus:font-bold focus:text-wine-900 focus:shadow-lg"
    >
      Pular para o conteúdo principal
    </a>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("size-5 animate-spin text-accent", className)} aria-hidden />;
}

export function PageLoader({ label = "Carregando..." }: { label?: string }) {
  return (
    <div className="flex min-h-[50dvh] flex-col items-center justify-center gap-3 text-fg-soft">
      <Spinner className="size-7" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function ErrorState({
  title,
  message,
  onRetry,
  titleAs: Title = "h2",
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
  /** Use "h1" quando a mensagem de erro for o único conteúdo da página. */
  titleAs?: "h1" | "h2";
}) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-16 text-center">
      <div className="grid size-12 place-items-center rounded-2xl bg-primary-soft text-2xl" aria-hidden>
        😕
      </div>
      <Title className="font-display text-xl font-semibold text-heading">{title ?? "Algo saiu do forno errado"}</Title>
      <p className="text-sm leading-relaxed text-fg-soft">{message}</p>
      {onRetry ? (
        <Button variant="outline" onClick={onRetry} className="mt-2">
          Tentar novamente
        </Button>
      ) : null}
    </div>
  );
}

export function SectionTitle({
  eyebrow,
  title,
  description,
  align = "left",
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: "left" | "center";
  className?: string;
}) {
  return (
    <div className={cn(align === "center" && "mx-auto text-center", className)}>
      {eyebrow ? (
        <p className="mb-2 text-xs font-bold tracking-[0.22em] text-accent uppercase">{eyebrow}</p>
      ) : null}
      <h2 className="text-balance font-display text-3xl font-semibold text-heading sm:text-4xl">{title}</h2>
      {description ? <p className="mt-3 max-w-2xl text-pretty text-[15px] leading-relaxed text-fg-soft">{description}</p> : null}
    </div>
  );
}
