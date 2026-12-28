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
  adminEmail: (process.env.ADMIN_EMAIL ?? "admin@mariasgourmet.com.br").trim().toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD ?? "",
  sessionCookie: "mg_admin",
  sessionDays: 7,
};

export const MIN_ADMIN_PASSWORD_LENGTH = 12;

/** Retorna uma mensagem de erro se a senha inicial do admin não for forte o bastante. */
export function validateAdminPasswordStrength(password: string): string | null {
  if (password.length < MIN_ADMIN_PASSWORD_LENGTH) {
    return `Use pelo menos ${MIN_ADMIN_PASSWORD_LENGTH} caracteres.`;
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return "Use letras e números.";
  }
  return null;
}
