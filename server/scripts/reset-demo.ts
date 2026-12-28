/**
 * Recria o banco com o cardápio e as configurações de exemplo.
 * ATENÇÃO: apaga pedidos, produtos, categorias, bairros, uploads e usuários admin.
 * Use apenas em ambiente de demonstração/teste (não rode em produção com dados reais).
 */
import "dotenv/config";
import { config } from "../config";
import { openDatabase, resetDatabase, seedDatabase } from "../db";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

function isLocalDatabaseUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return LOCAL_HOSTS.has(url.hostname) || value.startsWith("postgresql://") && /@(localhost|127\.0\.0\.1)[:/]/.test(value);
  } catch {
    return false;
  }
}

if (process.env.NODE_ENV === "production" || !config.databaseUrl) {
  console.error("Recusado: o reset de demonstração não pode rodar em produção. Use apenas em ambiente local.");
  process.exit(1);
}
if (!isLocalDatabaseUrl(config.databaseUrl) && process.env.ALLOW_DEMO_RESET !== "1") {
  console.error(
    "Recusado: a DATABASE_URL atual não aponta para localhost. Para resetar um banco remoto de testes, defina ALLOW_DEMO_RESET=1.",
  );
  process.exit(1);
}

const db = await openDatabase();
await resetDatabase(db);
await seedDatabase(db);
await db.close();

console.log("Banco de demonstração recriado com sucesso.");
console.log(`Admin: ${config.adminEmail}`);
