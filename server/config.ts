import "dotenv/config";
import path from "node:path";

export const TIMEZONE = "America/Sao_Paulo";

export const config = {
  isProduction: process.env.NODE_ENV === "production",
  port: Number(process.env.PORT ?? 3001),
  /** URL de conexão do PostgreSQL (Supabase). Use o Transaction pooler na Vercel. */
  databaseUrl: process.env.DATABASE_URL ?? "",
  distDir: path.resolve(process.env.DIST_DIR ?? path.join(process.cwd(), "dist")),
  adminName: process.env.ADMIN_NAME ?? "Maria's Gourmet",
  /** Usuário (ou e-mail) de login do admin criado no seed. ADMIN_EMAIL é aceito por compatibilidade. */
  adminLogin: (process.env.ADMIN_USERNAME ?? process.env.ADMIN_EMAIL ?? "marias").trim().toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD ?? "",
  sessionCookie: "mg_admin",
  sessionDays: 7,
};

export const MIN_ADMIN_PASSWORD_LENGTH = 8;

/** Retorna uma mensagem de erro se a senha inicial do admin não tiver o tamanho mínimo. */
export function validateAdminPasswordStrength(password: string): string | null {
  if (password.length < MIN_ADMIN_PASSWORD_LENGTH) {
    return `Use pelo menos ${MIN_ADMIN_PASSWORD_LENGTH} caracteres.`;
  }
  return null;
}
