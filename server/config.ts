import "dotenv/config";
import path from "node:path";

export const TIMEZONE = "America/Sao_Paulo";

export const config = {
  isProduction: process.env.NODE_ENV === "production",
  port: Number(process.env.PORT ?? 3001),
  dataDir: path.resolve(process.env.DATA_DIR ?? path.join(process.cwd(), "data")),
  databasePath: process.env.DATABASE_PATH ?? path.join(process.env.DATA_DIR ?? path.join(process.cwd(), "data"), "marias.sqlite"),
  uploadsDir: path.join(process.env.DATA_DIR ?? path.join(process.cwd(), "data"), "uploads"),
  distDir: path.resolve(process.env.DIST_DIR ?? path.join(process.cwd(), "dist")),
  adminName: process.env.ADMIN_NAME ?? "Maria's Gourmet",
  adminEmail: (process.env.ADMIN_EMAIL ?? "admin@mariasgourmet.com.br").trim().toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD ?? "MariaGourmet@2026",
  sessionCookie: "mg_admin",
  sessionDays: 7,
};

export const DEFAULT_ADMIN_PASSWORD = "MariaGourmet@2026";
export const DEFAULT_ADMIN_EMAIL = "admin@mariasgourmet.com.br";
