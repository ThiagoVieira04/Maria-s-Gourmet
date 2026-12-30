import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { z } from "zod";
import type { AdminUser } from "../../shared/types";
import { Logo } from "../components/Logo";
import { Button, Field, Input, SkipLink } from "../components/ui";
import { ApiError, getMe, loginAdmin } from "../lib/api";
import { usePageTitle } from "../lib/use-page-title";
import { ADMIN_KEYS } from "./admin-context";

const loginSchema = z.object({
  identifier: z.string().trim().min(2, "Informe seu usuário."),
  password: z.string().min(1, "Informe a senha."),
});

type LoginValues = z.infer<typeof loginSchema>;

export function AdminLoginPage() {
  usePageTitle("Entrar no painel — Maria's Gourmet");
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [showPassword, setShowPassword] = useState(false);
  const from = (location.state as { from?: string } | null)?.from;
  const redirectTo = from && from.startsWith("/admin") && from !== "/admin/login" ? from : "/admin";

  const meQuery = useQuery<{ admin: AdminUser } | null>({
    queryKey: ADMIN_KEYS.me,
    queryFn: getMe,
    retry: false,
    staleTime: 60_000,
  });

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: "", password: "" },
  });

  if (meQuery.data?.admin) {
    return <Navigate to={redirectTo} replace />;
  }

  async function onSubmit(values: LoginValues) {
    try {
      const result = await loginAdmin(values.identifier, values.password);
      queryClient.setQueryData(ADMIN_KEYS.me, { admin: result.admin });
      queryClient.removeQueries({ queryKey: ADMIN_KEYS.bootstrap });
      toast.success(`Bem-vindo(a), ${result.admin.name.split(" ")[0]}!`);
      navigate(redirectTo, { replace: true });
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Não foi possível entrar agora. Tente novamente.";
      setError("root", { message });
    }
  }

  return (
    <div className="grid min-h-dvh bg-page lg:grid-cols-[1.05fr_1fr]">
      <SkipLink />
      {/* Painel institucional */}
      <aside className="pattern-wine relative hidden flex-col justify-between overflow-hidden p-10 text-cream-50 lg:flex xl:p-14">
        <div className="pattern-dots pointer-events-none absolute inset-0 opacity-30" aria-hidden />
        <div className="relative">
          <Link to="/" className="inline-flex items-center gap-3">
            <Logo className="size-14 rounded-2xl" priority />
            <span>
              <span className="block font-display text-2xl leading-tight font-semibold">Maria's Gourmet</span>
              <span className="text-xs font-bold tracking-[0.2em] text-gold-300 uppercase">Piabetá, Magé/RJ</span>
            </span>
          </Link>
        </div>

        <div className="relative max-w-lg">
          <p className="text-xs font-bold tracking-[0.22em] text-gold-300 uppercase">Painel da loja</p>
          <p className="mt-3 text-balance font-display text-4xl leading-[1.1] font-semibold xl:text-5xl">
            Tudo o que acontece na sua cozinha, em um só lugar.
          </p>
          <p className="mt-5 text-base leading-relaxed text-cream-100">
            Acompanhe pedidos em tempo real, confirme pagamentos PIX, ajuste o cardápio, os bairros atendidos e os horários da loja.
          </p>
          <ul className="mt-8 space-y-3.5 text-sm text-cream-100/85">
            {[
              "Pedidos novos aparecem automaticamente no painel",
              "Confirmação de PIX em um toque, com comanda para imprimir",
              "Cardápio, preços, fotos e disponibilidade sempre sob controle",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 size-4.5 shrink-0 text-gold-400" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-cream-100/85">Acesso restrito à equipe da loja.</p>
      </aside>

      {/* Formulário */}
      <main id="conteudo" tabIndex={-1} className="flex flex-col px-5 py-6 focus:outline-none sm:px-10 lg:justify-center lg:px-14 xl:px-20">
        <div className="mb-4 flex items-center justify-between lg:hidden">
          <Link to="/" className="flex items-center gap-2.5">
            <Logo className="size-11 rounded-xl" priority />
            <span>
              <span className="block font-display text-lg leading-tight font-semibold text-heading">Maria's Gourmet</span>
              <span className="text-[10px] font-bold tracking-[0.18em] text-accent uppercase">Painel da loja</span>
            </span>
          </Link>
          <Link to="/" className="inline-flex min-h-11 items-center px-2 text-xs font-bold text-brand-fg">
            Ver loja
          </Link>
        </div>

        <div className="mx-auto w-full max-w-md lg:mx-0">
          <span className="hidden items-center gap-2 rounded-full bg-primary-soft px-3.5 py-1.5 text-xs font-bold text-brand-fg lg:inline-flex">
            <LockKeyhole className="size-3.5" /> Área restrita
          </span>
          <h1 className="font-display text-2xl font-semibold text-heading lg:mt-4 lg:text-3xl sm:text-4xl">Entrar no painel</h1>
          <p className="mt-1 text-sm text-fg-soft lg:hidden">Acesso restrito à equipe da loja.</p>
          <p className="mt-2 hidden text-sm leading-relaxed text-fg-soft lg:block">
            Use seu usuário (ou e-mail) e a senha de administrador da loja para gerenciar pedidos e o cardápio.
          </p>

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-7 space-y-4 rounded-3xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-7">
            <Field label="Usuário ou e-mail" htmlFor="admin-identifier" error={errors.identifier?.message} required>
              <Input
                id="admin-identifier"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="Seu usuário ou e-mail"
                autoFocus
                {...register("identifier")}
              />
            </Field>

            <Field label="Senha" htmlFor="admin-password" error={errors.password?.message} required>
              <div className="relative">
                <Input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Sua senha"
                  className="pr-13"
                  {...register("password")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  aria-pressed={showPassword}
                  className="absolute top-1/2 right-1 grid size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-lg text-fg-soft transition-colors hover:bg-primary-soft hover:text-brand-fg"
                >
                  {showPassword ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
                </button>
              </div>
            </Field>

            {errors.root?.message ? (
              <p role="alert" className="rounded-xl border border-danger-line bg-danger-soft px-3.5 py-2.5 text-sm font-semibold text-danger">
                {errors.root.message}
              </p>
            ) : null}

            <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
              <LockKeyhole className="size-4.5" /> Entrar no painel
            </Button>

            <p className="text-center text-xs leading-relaxed text-fg-soft">
              Esqueceu a senha? Fale com o responsável técnico para redefinir o acesso.
            </p>
          </form>

          <Link to="/" className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-brand-fg hover:text-accent">
            <ArrowLeft className="size-4" /> Voltar para a loja
          </Link>
        </div>
      </main>
    </div>
  );
}
