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
import { Button, Field, Input } from "../components/ui";
import { ApiError, getMe, loginAdmin } from "../lib/api";
import { ADMIN_KEYS } from "./admin-context";

const loginSchema = z.object({
  email: z.string().trim().email("Informe um e-mail válido."),
  password: z.string().min(1, "Informe a senha."),
});

type LoginValues = z.infer<typeof loginSchema>;

export function AdminLoginPage() {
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
    defaultValues: { email: "", password: "" },
  });

  if (meQuery.data?.admin) {
    return <Navigate to={redirectTo} replace />;
  }

  async function onSubmit(values: LoginValues) {
    try {
      const result = await loginAdmin(values.email, values.password);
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
    <div className="grid min-h-dvh bg-cream-50 lg:grid-cols-[1.05fr_1fr]">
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
          <h1 className="mt-3 text-balance font-display text-4xl leading-[1.1] font-semibold xl:text-5xl">
            Tudo o que acontece na sua cozinha, em um só lugar.
          </h1>
          <p className="mt-5 text-base leading-relaxed text-cream-100/80">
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

        <p className="relative text-xs text-cream-100/50">Acesso restrito à equipe da loja.</p>
      </aside>

      {/* Formulário */}
      <main className="flex flex-col px-5 py-6 sm:px-10 lg:justify-center lg:px-14 xl:px-20">
        <div className="mb-8 flex items-center justify-between lg:hidden">
          <Link to="/" className="flex items-center gap-2.5">
            <Logo className="size-11 rounded-xl" priority />
            <span>
              <span className="block font-display text-lg leading-tight font-semibold text-wine-900">Maria's Gourmet</span>
              <span className="text-[10px] font-bold tracking-[0.18em] text-gold-600 uppercase">Painel da loja</span>
            </span>
          </Link>
          <Link to="/" className="text-xs font-bold text-wine-700">
            Ver loja
          </Link>
        </div>

        <div className="mx-auto w-full max-w-md lg:mx-0">
          <div className="hidden lg:block">
            <span className="inline-flex items-center gap-2 rounded-full bg-wine-700/8 px-3.5 py-1.5 text-xs font-bold text-wine-700">
              <LockKeyhole className="size-3.5" /> Área restrita
            </span>
            <h2 className="mt-4 font-display text-3xl font-semibold text-wine-900 sm:text-4xl">Entrar no painel</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              Use o e-mail e a senha de administrador da loja para gerenciar pedidos e o cardápio.
            </p>
          </div>
          <div className="lg:hidden">
            <h2 className="font-display text-2xl font-semibold text-wine-900">Entrar no painel</h2>
            <p className="mt-1 text-sm text-ink-soft">Acesso restrito à equipe da loja.</p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-7 space-y-4 rounded-3xl border border-wine-700/8 bg-white p-5 shadow-[var(--shadow-card)] sm:p-7">
            <Field label="E-mail" htmlFor="admin-email" error={errors.email?.message} required>
              <Input
                id="admin-email"
                type="email"
                autoComplete="username"
                inputMode="email"
                placeholder="voce@mariasgourmet.com.br"
                autoFocus
                {...register("email")}
              />
            </Field>

            <Field label="Senha" htmlFor="admin-password" error={errors.password?.message} required>
              <div className="relative">
                <Input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Sua senha"
                  className="pr-12"
                  {...register("password")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-lg text-ink-soft transition-colors hover:bg-wine-700/8 hover:text-wine-700"
                >
                  {showPassword ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
                </button>
              </div>
            </Field>

            {errors.root?.message ? (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">
                {errors.root.message}
              </p>
            ) : null}

            <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
              <LockKeyhole className="size-4.5" /> Entrar no painel
            </Button>

            <p className="text-center text-xs leading-relaxed text-ink-soft">
              Esqueceu a senha? Fale com o responsável técnico para redefinir o acesso.
            </p>
          </form>

          <Link to="/" className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-wine-700 hover:text-gold-600">
            <ArrowLeft className="size-4" /> Voltar para a loja
          </Link>
        </div>
      </main>
    </div>
  );
}
