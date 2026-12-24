import type { IncomingMessage, ServerResponse } from "node:http";
import { createApp } from "../server/app";
import { openDatabase, seedDatabase } from "../server/db";

type App = ReturnType<typeof createApp>;

let appPromise: Promise<App> | null = null;

async function getApp(): Promise<App> {
  if (!appPromise) {
    appPromise = (async () => {
      const db = await openDatabase();
      await seedDatabase(db);
      return createApp({ db, serveFrontend: false, rateLimit: true });
    })().catch((error: unknown) => {
      appPromise = null;
      throw error;
    });
  }
  return appPromise;
}

/** Função serverless da Vercel: toda rota /api/* e /uploads/* chega aqui via vercel.json. */
export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const app = await getApp();
    app(
      req as unknown as Parameters<App>[0],
      res as unknown as Parameters<App>[1],
    );
  } catch (error) {
    console.error("[api] falha ao inicializar o servidor", error);
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(
      JSON.stringify({
        error: "Tivemos um problema inesperado. Tente novamente em instantes.",
        code: "INTERNAL_ERROR",
      }),
    );
  }
}
