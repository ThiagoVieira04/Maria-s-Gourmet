import { createApp } from "./app";
import { config } from "./config";
import { openDatabase, seedDatabase } from "./db";

const db = await openDatabase();
await seedDatabase(db);

const app = createApp({ db, serveFrontend: true });

const server = app.listen(config.port, () => {
  const mode = config.isProduction ? "produção" : "desenvolvimento";
  console.log(`\n  Maria's Gourmet • API (${mode})`);
  console.log(`  → http://localhost:${config.port}`);
  console.log(`  → Admin: http://localhost:${config.port}/admin`);
  console.log(`  → Cardápio: http://localhost:${config.port}/cardapio\n`);
});

let shuttingDown = false;
function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n[${signal}] Encerrando servidor...`);
  server.close(async () => {
    try {
      await db.close();
    } catch {
      // Banco já encerrado.
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
