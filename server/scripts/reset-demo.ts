/**
 * Recria o banco com o cardápio e as configurações de exemplo.
 * ATENÇÃO: apaga pedidos, produtos, categorias, bairros, uploads e usuários admin.
 * Use apenas em ambiente de demonstração/teste (não rode em produção com dados reais).
 */
import "dotenv/config";
import { config } from "../config";
import { openDatabase, resetDatabase, seedDatabase } from "../db";

const db = await openDatabase();
await resetDatabase(db);
await seedDatabase(db);
await db.close();

console.log("Banco de demonstração recriado com sucesso.");
console.log(`Admin: ${config.adminEmail}`);
