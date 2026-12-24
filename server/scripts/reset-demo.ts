/**
 * Recria o banco local com o cardápio e as configurações de exemplo.
 * ATENÇÃO: apaga pedidos, produtos, categorias, bairros e usuários admin.
 * Imagens enviadas em data/uploads não são removidas.
 */
import "dotenv/config";
import fs from "node:fs";
import { config } from "../config";
import { openDatabase, seedDatabase } from "../db";

const dbPath = config.databasePath;
if (dbPath === ":memory:") {
  console.error("DATABASE_PATH=:memory: não pode ser recriado por este script.");
  process.exit(1);
}

for (const suffix of ["", "-wal", "-shm"]) {
  const target = `${dbPath}${suffix}`;
  if (fs.existsSync(target)) fs.rmSync(target, { force: true });
}

const db = openDatabase(dbPath);
seedDatabase(db);
db.close();

console.log(`Banco de demonstração recriado em ${dbPath}`);
console.log(`Admin: ${config.adminEmail}`);
