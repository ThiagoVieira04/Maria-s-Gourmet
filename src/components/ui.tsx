import * as Dialog from "@radix-ui/react-dialog";
import { Loader2, X } from "lucide-react";
import {
  forwardRef,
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
  primary: "bg-wine-700 text-cream-50 hover:bg-wine-600 active:bg-wine-800 shadow-sm",
  gold: "bg-gold-500 text-wine-900 hover:bg-gold-400 active:bg-gold-600 shadow-sm font-bold",
  outline: "border border-wine-700/25 bg-white/70 text-wine-700 hover:bg-wine-700 hover:text-cream-50",
  ghost: "text-ink hover:bg-wine-700/8",
  danger: "bg-red-600 text-white hover:bg-red-700",
  soft: "bg-wine-700/8 text-wine-700 hover:bg-wine-700/15",
  success: "bg-leaf-500 text-white hover:bg-leaf-600",
};

const buttonSizes: Record<ButtonSize, string> = {
  sm: "h-9 px-3.5 text-sm gap-1.5 rounded-xl",
  md: "h-11 px-5 text-sm gap-2 rounded-xl",
  lg: "h-13 px-6 text-base gap-2.5 rounded-2xl",
  icon: "h-10 w-10 rounded-xl",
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
  return (
    <div className={cn("space-y-1.5", className)}>
      {label ? (
        <label htmlFor={htmlFor} className="block text-sm font-semibold text-ink">
          {label}
          {required ? <span className="text-wine-600"> *</span> : null}
        </label>
      ) : null}
      {children}
      {error ? (
        <p role="alert" className="text-xs font-semibold text-red-700">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs leading-relaxed text-ink-soft">{hint}</p>
      ) : null}
    </div>
  );
}

const fieldBase =
  "w-full rounded-xl border border-wine-700/15 bg-white px-3.5 text-[15px] text-ink placeholder:text-ink-soft/55 shadow-[inset_0_1px_2px_rgb(42_7_11/0.04)] transition-colors focus:border-gold-500 focus:ring-2 focus:ring-gold-400/35 focus:outline-none disabled:cursor-not-allowed disabled:bg-cream-100 disabled:text-ink-soft";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...props },
  ref,
) {
  return <input ref={ref} className={cn(fieldBase, "h-11", className)} {...props} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea(
  { className, rows = 3, ...props },
  ref,
) {
  return <textarea ref={ref} rows={rows} className={cn(fieldBase, "resize-y py-2.5 leading-relaxed", className)} {...props} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, children, ...props },
  ref,
) {
  return (
    <select ref={ref} className={cn(fieldBase, "h-11 cursor-pointer pr-9", className)} {...props}>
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
        <span className="block text-sm font-semibold text-ink">{label}</span>
        {description ? <span className="mt-0.5 block text-xs leading-relaxed text-ink-soft">{description}</span> : null}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors",
          checked ? "bg-leaf-500" : "bg-wine-700/20",
        )}
      >
        <span
          className={cn(
            "inline-block size-5 transform rounded-full bg-white shadow-sm transition-transform",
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
        className ?? "bg-cream-200 text-ink-soft ring-wine-700/10",
      )}
    >
      {children}
    </span>
  );
}

/* ---------------------------------- Modal --------------------------------- */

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

  if (side === "right") {
    return (
      <Dialog.Root open={open} onOpenChange={onOpenChange}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-wine-950/55 backdrop-blur-[2px] data-[state=open]:animate-fade-in" />
          <Dialog.Content
            aria-describedby={description ? undefined : undefined}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-full flex-col bg-cream-50 shadow-2xl outline-none data-[state=open]:animate-[slide-in-right_0.28s_cubic-bezier(0.22,1,0.36,1)] sm:max-w-xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-wine-700/10 px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <Dialog.Title className="font-display text-xl font-semibold text-wine-900">{title}</Dialog.Title>
                {description ? (
                  <Dialog.Description className="mt-0.5 text-sm text-ink-soft">{description}</Dialog.Description>
                ) : null}
              </div>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Fechar"
                  className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full bg-wine-700/8 text-wine-700 transition-colors hover:bg-wine-700/15"
                >
                  <X className="size-5" />
                </button>
              </Dialog.Close>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
            {footer ? <div className="border-t border-wine-700/10 bg-cream-50 px-5 py-4 sm:px-6">{footer}</div> : null}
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
            "fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-cream-50 shadow-2xl outline-none data-[state=open]:animate-slide-up sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[90dvh] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl",
            maxWidth,
          )}
          {...(description ? {} : { "aria-describedby": undefined })}
        >
          <div className="flex items-start justify-between gap-4 border-b border-wine-700/10 px-5 py-4">
            <div className="min-w-0">
              <Dialog.Title className="font-display text-xl font-semibold text-wine-900">{title}</Dialog.Title>
              {description ? <Dialog.Description className="mt-0.5 text-sm text-ink-soft">{description}</Dialog.Description> : null}
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Fechar"
                className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full bg-wine-700/8 text-wine-700 transition-colors hover:bg-wine-700/15"
              >
                <X className="size-5" />
              </button>
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
          {footer ? <div className="border-t border-wine-700/10 bg-cream-50 px-5 py-4 safe-bottom">{footer}</div> : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/* ------------------------------- Utilitários ------------------------------ */

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("size-5 animate-spin text-gold-500", className)} aria-hidden />;
}

export function PageLoader({ label = "Carregando..." }: { label?: string }) {
  return (
    <div className="flex min-h-[50dvh] flex-col items-center justify-center gap-3 text-ink-soft">
      <Spinner className="size-7" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function ErrorState({ title, message, onRetry }: { title?: string; message: string; onRetry?: () => void }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-16 text-center">
      <div className="grid size-12 place-items-center rounded-2xl bg-wine-700/10 text-2xl">😕</div>
      <h2 className="font-display text-xl font-semibold text-wine-900">{title ?? "Algo saiu do forno errado"}</h2>
      <p className="text-sm leading-relaxed text-ink-soft">{message}</p>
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
        <p className="mb-2 text-xs font-bold tracking-[0.22em] text-gold-600 uppercase">{eyebrow}</p>
      ) : null}
      <h2 className="text-balance font-display text-3xl font-semibold text-wine-900 sm:text-4xl">{title}</h2>
      {description ? <p className="mt-3 max-w-2xl text-pretty text-[15px] leading-relaxed text-ink-soft">{description}</p> : null}
    </div>
  );
}
