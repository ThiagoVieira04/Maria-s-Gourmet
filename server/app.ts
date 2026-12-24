import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import cookieParser from "cookie-parser";
import express, { type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import type { AdminBootstrapResponse, AdminUser, PublicStoreResponse } from "../shared/types";
import { config } from "./config";
import { hashPassword, nowIso, verifyPassword, type Db } from "./db";
import { HttpError } from "./errors";
import {
  createOrder,
  customerMarkPixPaid,
  getAdminOrder,
  getAdminSummary,
  getPublicOrder,
  listAdminOrders,
  updateOrderPayment,
  updateOrderStatus,
  type AdminOrderGroup,
} from "./order-service";
import {
  createCategory,
  createProduct,
  createSession,
  createZone,
  deleteAdminSessions,
  deleteCategory,
  deleteProduct,
  deleteSession,
  deleteZone,
  findAdminByEmail,
  getAdminBySessionToken,
  getSettings,
  listCategories,
  listProducts,
  listZones,
  saveSettings,
  updateAdminPassword,
  updateCategory,
  updateProduct,
  updateZone,
} from "./repository";
import { computeStoreState } from "./store-state";
import {
  categoryInputSchema,
  changePasswordSchema,
  createOrderSchema,
  loginSchema,
  parseInput,
  paymentActionSchema,
  productInputSchema,
  settingsSchema,
  statusUpdateSchema,
  zoneInputSchema,
} from "./validation";

export interface CreateAppOptions {
  db: Db;
  distDir?: string;
  serveFrontend?: boolean;
  rateLimit?: boolean;
}

type AsyncHandler = (req: Request, res: Response, next: NextFunction) => Promise<unknown> | unknown;

function asyncHandler(handler: AsyncHandler) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

function parseId(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, "Identificador inválido.", "INVALID_ID");
  return id;
}

function isSecureRequest(req: Request): boolean {
  return req.secure || req.headers["x-forwarded-proto"] === "https";
}

function publicSettings(settings: Awaited<ReturnType<typeof getSettings>>) {
  return {
    ...settings,
    payments: {
      pixEnabled: settings.payments.pixEnabled,
      cashEnabled: settings.payments.cashEnabled,
      cardEnabled: settings.payments.cardEnabled,
    },
  };
}

async function publicStorePayload(db: Db): Promise<PublicStoreResponse> {
  const [settings, zones, categories, products] = await Promise.all([
    getSettings(db),
    listZones(db, false),
    listCategories(db, false),
    listProducts(db, { publicOnly: true }),
  ]);
  const deliveryEta = zones.length
    ? {
        minMinutes: Math.min(...zones.map((zone) => zone.etaMinMinutes)),
        maxMinutes: Math.max(...zones.map((zone) => zone.etaMaxMinutes)),
      }
    : null;

  return {
    settings: publicSettings(settings),
    state: computeStoreState(settings),
    categories,
    products,
    zones,
    deliveryEta,
  };
}

/** Rate limiter simples em memória (suficiente para uma loja em um único processo). */
function createRateLimiter(enabled: boolean) {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  return (key: string, limit: number, windowMs: number): boolean => {
    if (!enabled) return true;
    const now = Date.now();
    const current = buckets.get(key);
    if (!current || current.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      if (buckets.size > 5000) {
        for (const [bucketKey, bucket] of buckets) {
          if (bucket.resetAt <= now) buckets.delete(bucketKey);
        }
      }
      return true;
    }
    current.count += 1;
    return current.count <= limit;
  };
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
});

const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

/**
 * Política de segurança aplicada em produção.
 * `connect-src` libera apenas a API do próprio site e o ViaCEP (preenchimento automático do endereço no checkout).
 */
export const PRODUCTION_CSP =
  "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' https://viacep.com.br; font-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";

export function createApp(options: CreateAppOptions) {
  const { db } = options;
  const distDir = options.distDir ?? config.distDir;
  const serveFrontend = options.serveFrontend ?? true;
  const allow = createRateLimiter(options.rateLimit ?? true);

  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    if (config.isProduction) {
      res.setHeader("Content-Security-Policy", PRODUCTION_CSP);
    }
    next();
  });

  /* Imagens enviadas pelo painel: guardadas no PostgreSQL para funcionar em ambiente serverless. */
  app.get(
    "/uploads/:filename",
    asyncHandler(async (req, res) => {
      const filename = String(req.params.filename ?? "");
      const row = await db.get<{ mime_type: string; data: string }>(
        "SELECT mime_type, data FROM uploads WHERE filename = ?",
        [filename],
      );
      if (!row) {
        res.status(404).end();
        return;
      }
      res.setHeader("Content-Type", row.mime_type);
      res.setHeader("Cache-Control", "public, max-age=604800, immutable");
      res.send(Buffer.from(row.data, "base64"));
    }),
  );

  /* ------------------------------- Público ------------------------------- */

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, time: new Date().toISOString() });
  });

  app.get(
    "/api/store",
    asyncHandler(async (_req, res) => {
      res.json(await publicStorePayload(db));
    }),
  );

  app.post(
    "/api/orders",
    asyncHandler(async (req, res) => {
      if (!allow(`order:${req.ip ?? "unknown"}`, 120, 10 * 60 * 1000)) {
        throw new HttpError(429, "Muitos pedidos em pouco tempo. Aguarde alguns minutos e tente novamente.", "RATE_LIMITED");
      }
      const input = parseInput(createOrderSchema, req.body);
      const settings = await getSettings(db);
      const result = await createOrder(db, settings, input);
      res.status(201).json({ token: result.token, code: result.code });
    }),
  );

  app.get(
    "/api/orders/:token",
    asyncHandler(async (req, res) => {
      const token = String(req.params.token ?? "");
      const order = await getPublicOrder(db, token);
      res.json(order);
    }),
  );

  app.post(
    "/api/orders/:token/pix-paid",
    asyncHandler(async (req, res) => {
      const token = String(req.params.token ?? "");
      const order = await customerMarkPixPaid(db, token);
      res.json(order);
    }),
  );

  /* -------------------------------- Auth --------------------------------- */

  app.post(
    "/api/auth/login",
    asyncHandler(async (req, res) => {
      if (!allow(`login:${req.ip ?? "unknown"}`, 20, 15 * 60 * 1000)) {
        throw new HttpError(429, "Muitas tentativas de login. Aguarde alguns minutos.", "RATE_LIMITED");
      }
      const { email, password } = parseInput(loginSchema, req.body);
      const admin = await findAdminByEmail(db, email);
      if (!admin || !verifyPassword(password, admin.passwordHash)) {
        throw new HttpError(401, "E-mail ou senha inválidos.", "INVALID_CREDENTIALS");
      }
      const token = await createSession(db, admin.id, config.sessionDays);
      res.cookie(config.sessionCookie, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: isSecureRequest(req),
        path: "/",
        maxAge: config.sessionDays * 24 * 60 * 60 * 1000,
      });
      res.json({ admin: { id: admin.id, name: admin.name, email: admin.email } satisfies AdminUser });
    }),
  );

  app.post(
    "/api/auth/logout",
    asyncHandler(async (req, res) => {
      const token = req.cookies?.[config.sessionCookie];
      if (typeof token === "string") await deleteSession(db, token);
      res.clearCookie(config.sessionCookie, { path: "/", httpOnly: true, sameSite: "lax" });
      res.json({ ok: true });
    }),
  );

  const requireAdmin = asyncHandler(async (req, res, next) => {
    const token = req.cookies?.[config.sessionCookie];
    const admin = typeof token === "string" ? await getAdminBySessionToken(db, token) : null;
    if (!admin) {
      throw new HttpError(401, "Sua sessão expirou. Entre novamente.", "UNAUTHORIZED");
    }
    res.locals.admin = admin satisfies AdminUser;
    next();
  });

  app.get("/api/auth/me", requireAdmin, (_req, res) => {
    res.json({ admin: res.locals.admin as AdminUser });
  });

  app.post(
    "/api/auth/change-password",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const admin = res.locals.admin as AdminUser;
      const { currentPassword, newPassword } = parseInput(changePasswordSchema, req.body);
      const stored = await findAdminByEmail(db, admin.email);
      if (!stored || !verifyPassword(currentPassword, stored.passwordHash)) {
        throw new HttpError(400, "A senha atual está incorreta.", "INVALID_PASSWORD");
      }
      await updateAdminPassword(db, admin.id, hashPassword(newPassword));
      await deleteAdminSessions(db, admin.id);
      const token = await createSession(db, admin.id, config.sessionDays);
      res.cookie(config.sessionCookie, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: isSecureRequest(req),
        path: "/",
        maxAge: config.sessionDays * 24 * 60 * 60 * 1000,
      });
      res.json({ ok: true });
    }),
  );

  /* ------------------------------- Admin --------------------------------- */

  app.get(
    "/api/admin/bootstrap",
    requireAdmin,
    asyncHandler(async (_req, res) => {
      const [settings, categories, products, zones] = await Promise.all([
        getSettings(db),
        listCategories(db, true),
        listProducts(db),
        listZones(db, true),
      ]);
      const payload: AdminBootstrapResponse = {
        settings,
        state: computeStoreState(settings),
        categories,
        products,
        zones,
        admin: res.locals.admin as AdminUser,
      };
      res.json(payload);
    }),
  );

  app.put(
    "/api/admin/settings",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const input = parseInput(settingsSchema, req.body);
      const settings = await saveSettings(db, input);
      res.json({ settings, state: computeStoreState(settings) });
    }),
  );

  app.get(
    "/api/admin/summary",
    requireAdmin,
    asyncHandler(async (_req, res) => {
      res.json(await getAdminSummary(db));
    }),
  );

  app.get(
    "/api/admin/orders",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const allowedGroups: AdminOrderGroup[] = ["all", "pending_pix", "awaiting_pix", "active", "done", "cancelled"];
      const rawGroup = typeof req.query.group === "string" ? req.query.group : "all";
      const group = (allowedGroups as string[]).includes(rawGroup) ? (rawGroup as AdminOrderGroup) : "all";
      const q = typeof req.query.q === "string" ? req.query.q : "";
      res.json({ orders: await listAdminOrders(db, { group, q }) });
    }),
  );

  app.get(
    "/api/admin/orders/:id",
    requireAdmin,
    asyncHandler(async (req, res) => {
      res.json(await getAdminOrder(db, parseId(req.params.id)));
    }),
  );

  app.patch(
    "/api/admin/orders/:id/status",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const input = parseInput(statusUpdateSchema, req.body);
      res.json(await updateOrderStatus(db, parseId(req.params.id), input.status, input.note));
    }),
  );

  app.post(
    "/api/admin/orders/:id/payment",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const input = parseInput(paymentActionSchema, req.body);
      res.json(await updateOrderPayment(db, parseId(req.params.id), input.action));
    }),
  );

  /* Categorias */
  app.post(
    "/api/admin/categories",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const input = parseInput(categoryInputSchema, req.body);
      res.status(201).json(await createCategory(db, input));
    }),
  );

  app.patch(
    "/api/admin/categories/:id",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const input = parseInput(categoryInputSchema, req.body);
      res.json(await updateCategory(db, parseId(req.params.id), input));
    }),
  );

  app.delete(
    "/api/admin/categories/:id",
    requireAdmin,
    asyncHandler(async (req, res) => {
      await deleteCategory(db, parseId(req.params.id));
      res.json({ ok: true });
    }),
  );

  /* Produtos */
  app.post(
    "/api/admin/products",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const input = parseInput(productInputSchema, req.body);
      res.status(201).json(await createProduct(db, input));
    }),
  );

  app.patch(
    "/api/admin/products/:id",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const input = parseInput(productInputSchema, req.body);
      res.json(await updateProduct(db, parseId(req.params.id), input));
    }),
  );

  app.delete(
    "/api/admin/products/:id",
    requireAdmin,
    asyncHandler(async (req, res) => {
      await deleteProduct(db, parseId(req.params.id));
      res.json({ ok: true });
    }),
  );

  /* Zonas de entrega */
  app.post(
    "/api/admin/zones",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const input = parseInput(zoneInputSchema, req.body);
      res.status(201).json(await createZone(db, input));
    }),
  );

  app.patch(
    "/api/admin/zones/:id",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const input = parseInput(zoneInputSchema, req.body);
      res.json(await updateZone(db, parseId(req.params.id), input));
    }),
  );

  app.delete(
    "/api/admin/zones/:id",
    requireAdmin,
    asyncHandler(async (req, res) => {
      await deleteZone(db, parseId(req.params.id));
      res.json({ ok: true });
    }),
  );

  /* Upload de imagens */
  app.post(
    "/api/admin/uploads",
    requireAdmin,
    (req, res, next) => {
      upload.single("file")(req, res, (error: unknown) => {
        if (error) next(error);
        else next();
      });
    },
    asyncHandler(async (req, res) => {
      const file = req.file;
      if (!file) throw new HttpError(400, "Selecione uma imagem para enviar.", "NO_FILE");
      const extension = IMAGE_TYPES[file.mimetype];
      if (!extension) throw new HttpError(400, "Formato inválido. Envie JPG, PNG ou WebP.", "INVALID_FILE_TYPE");
      const filename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${extension}`;
      await db.run("INSERT INTO uploads (filename, mime_type, data, created_at) VALUES (?, ?, ?, ?)", [
        filename,
        file.mimetype,
        file.buffer.toString("base64"),
        nowIso(),
      ]);
      res.status(201).json({ url: `/uploads/${filename}` });
    }),
  );

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Rota não encontrada." });
  });

  /* --------------------------- Frontend (SPA) ---------------------------- */

  if (serveFrontend) {
    const indexHtml = path.join(distDir, "index.html");
    if (fs.existsSync(indexHtml)) {
      app.use(express.static(distDir, { index: false, maxAge: "1h" }));
      app.use((req, res, next) => {
        if (req.method !== "GET" && req.method !== "HEAD") {
          next();
          return;
        }
        res.setHeader("Cache-Control", "no-cache");
        res.sendFile(indexHtml);
      });
    }
  }

  /* ---------------------------- Erros ------------------------------------ */

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof HttpError) {
      res.status(error.status).json({ error: error.message, code: error.code, details: error.details });
      return;
    }
    if (error instanceof multer.MulterError) {
      const message =
        error.code === "LIMIT_FILE_SIZE" ? "A imagem é muito grande. Envie arquivos de até 5 MB." : "Não foi possível enviar a imagem.";
      res.status(400).json({ error: message, code: error.code });
      return;
    }
    if (error instanceof SyntaxError && "body" in error) {
      res.status(400).json({ error: "Os dados enviados estão em formato inválido. Tente novamente.", code: "INVALID_JSON" });
      return;
    }
    console.error("[erro interno]", error);
    res.status(500).json({ error: "Tivemos um problema inesperado. Tente novamente em instantes.", code: "INTERNAL_ERROR" });
  });

  return app;
}
