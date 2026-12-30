import { z } from "zod";
import { HttpError } from "./errors";
import { onlyDigits } from "./pix";

export const ORDER_STATUSES = [
  "awaiting_payment",
  "payment_review",
  "received",
  "preparing",
  "out_for_delivery",
  "ready_for_pickup",
  "delivered",
  "picked_up",
  "cancelled",
] as const;

export const PAYMENT_METHODS = ["pix", "cash", "card"] as const;
export const PAYMENT_STATUSES = ["pending", "review", "paid"] as const;
export const FULFILLMENTS = ["delivery", "pickup"] as const;

export function parseInput<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
    throw new HttpError(422, issues[0]?.message ?? "Dados inválidos.", "VALIDATION_ERROR", issues);
  }
  return result.data;
}

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const loginIdentifierSchema = z
  .string()
  .trim()
  .min(2, "Informe seu usuário ou e-mail.")
  .max(120, "Usuário muito longo.")
  .regex(/^[A-Za-z0-9._@+-]+$/, "Use apenas letras, números, ponto, hífen, sublinhado, + ou @.");

export const loginSchema = z.object({
  identifier: loginIdentifierSchema,
  password: z.string().min(1, "Informe a senha.").max(200),
});

export const changeUsernameSchema = z.object({
  currentPassword: z.string().min(1, "Informe a senha atual."),
  newUsername: loginIdentifierSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Informe a senha atual."),
  newPassword: z
    .string()
    .min(8, "A nova senha precisa ter pelo menos 8 caracteres.")
    .max(120),
});

export const categoryInputSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome da categoria.").max(40, "Nome muito longo."),
  description: z.string().trim().max(180, "Descrição muito longa.").default(""),
  sortOrder: z.number().int().min(0).max(999).default(0),
  active: z.boolean().default(true),
});

const optionInputSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do adicional.").max(50),
  priceCents: z.number().int().min(0, "Preço inválido.").max(999990),
  active: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(999).default(0),
});

const optionGroupInputSchema = z
  .object({
    name: z.string().trim().min(2, "Informe o nome do grupo de opções.").max(50),
    minSelected: z.number().int().min(0).max(20),
    maxSelected: z.number().int().min(1, "O máximo deve ser pelo menos 1.").max(20),
    sortOrder: z.number().int().min(0).max(999).default(0),
    options: z.array(optionInputSchema).min(1, "Cada grupo precisa de pelo menos uma opção.").max(20),
  })
  .superRefine((group, ctx) => {
    if (group.minSelected > group.maxSelected) {
      ctx.addIssue({ code: "custom", message: "O mínimo de escolhas não pode ser maior que o máximo.", path: ["minSelected"] });
    }
    if (group.minSelected > group.options.length) {
      ctx.addIssue({ code: "custom", message: "O mínimo de escolhas é maior que o número de opções.", path: ["minSelected"] });
    }
  });

const imageUrlSchema = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? null : value),
  z
    .string()
    .trim()
    .max(600, "URL de imagem muito longa.")
    .refine(
      (value) => /^(https:\/\/|\/(images|uploads)\/).+/.test(value),
      "Use uma imagem enviada ou uma URL https válida.",
    )
    .nullable(),
);

export const productInputSchema = z
  .object({
    categoryId: z.number().int().positive("Escolha uma categoria."),
    name: z.string().trim().min(2, "Informe o nome do produto.").max(80, "Nome muito longo."),
    description: z.string().trim().max(320, "Descrição muito longa.").default(""),
    priceCents: z.number().int().min(0, "Preço inválido.").max(999990, "Preço muito alto."),
    promoPriceCents: z.number().int().min(0).max(999990).nullable().default(null),
    imageUrl: imageUrlSchema.default(null),
    includes: z.string().trim().max(160, "Texto de itens inclusos muito longo.").default(""),
    active: z.boolean().default(true),
    available: z.boolean().default(true),
    featured: z.boolean().default(false),
    sortOrder: z.number().int().min(0).max(999).default(0),
    optionGroups: z.array(optionGroupInputSchema).max(6, "Máximo de 6 grupos de opções.").default([]),
  })
  .superRefine((product, ctx) => {
    if (product.promoPriceCents !== null) {
      if (product.promoPriceCents <= 0) {
        ctx.addIssue({ code: "custom", message: "O preço promocional deve ser maior que zero.", path: ["promoPriceCents"] });
      } else if (product.promoPriceCents >= product.priceCents) {
        ctx.addIssue({
          code: "custom",
          message: "O preço promocional deve ser menor que o preço normal.",
          path: ["promoPriceCents"],
        });
      }
    }
  });

export const zoneInputSchema = z
  .object({
    name: z.string().trim().min(2, "Informe o nome do bairro/região.").max(70, "Nome muito longo."),
    feeCents: z.number().int().min(0, "Taxa inválida.").max(99990, "Taxa muito alta."),
    etaMinMinutes: z.number().int().min(5, "Tempo mínimo inválido.").max(240),
    etaMaxMinutes: z.number().int().min(5, "Tempo máximo inválido.").max(360),
    active: z.boolean().default(true),
    sortOrder: z.number().int().min(0).max(999).default(0),
  })
  .superRefine((zone, ctx) => {
    if (zone.etaMaxMinutes < zone.etaMinMinutes) {
      ctx.addIssue({ code: "custom", message: "O tempo máximo deve ser maior ou igual ao mínimo.", path: ["etaMaxMinutes"] });
    }
  });

const hourSchema = z
  .object({
    day: z.number().int().min(0).max(6),
    closed: z.boolean(),
    open: z.string().regex(timeRegex, "Horário de abertura inválido."),
    close: z.string().regex(timeRegex, "Horário de fechamento inválido."),
  })
  .superRefine((hour, ctx) => {
    if (!hour.closed && hour.open === hour.close) {
      ctx.addIssue({ code: "custom", message: "Horário de abertura e fechamento não podem ser iguais.", path: ["close"] });
    }
  });

const whatsappSchema = z
  .string()
  .trim()
  .transform((value) => onlyDigits(value))
  .refine((value) => value === "" || (value.length >= 10 && value.length <= 13), "WhatsApp inválido. Use DDD + número.")
  .default("");

export const settingsSchema = z.object({
  store: z.object({
    name: z.string().trim().min(2, "Informe o nome da loja.").max(60),
    tagline: z.string().trim().min(2, "Informe a frase de destaque.").max(180),
    description: z.string().trim().min(2, "Informe a descrição da loja.").max(500),
    whatsapp: whatsappSchema,
    addressLine: z.string().trim().min(2, "Informe o endereço/cidade.").max(160),
    city: z.string().trim().min(2, "Informe a cidade.").max(80),
    state: z.string().trim().length(2, "Use a sigla do estado (ex.: RJ).").transform((v) => v.toUpperCase()),
    instagram: z
      .string()
      .trim()
      .max(80)
      .refine((value) => value === "" || /^@?[A-Za-z0-9._]+$/.test(value), "Instagram inválido.")
      .default(""),
  }),
  hours: z.array(hourSchema).length(7, "Informe os horários dos 7 dias da semana.").superRefine((hours, ctx) => {
    const days = new Set(hours.map((h) => h.day));
    if (days.size !== 7) ctx.addIssue({ code: "custom", message: "Informe cada dia da semana uma única vez." });
  }),
  manualStatus: z.enum(["auto", "open", "closed"]),
  delivery: z.object({
    enabled: z.boolean(),
    pickupEnabled: z.boolean(),
    minOrderCents: z.number().int().min(0, "Pedido mínimo inválido.").max(999990),
    pickupAddress: z.string().trim().min(2, "Informe o endereço de retirada.").max(200),
    pickupInstructions: z.string().trim().max(400, "Instruções muito longas.").default(""),
  }),
  payments: z.object({
    pixEnabled: z.boolean(),
    cashEnabled: z.boolean(),
    cardEnabled: z.boolean(),
    pix: z.object({
      keyType: z.literal("cpf"),
      key: z
        .string()
        .trim()
        .transform((value) => onlyDigits(value))
        .refine((value) => value.length === 11, "A chave PIX deve ser um CPF com 11 dígitos."),
      beneficiary: z.string().trim().min(2, "Informe o nome do recebedor.").max(80),
      city: z
        .string()
        .trim()
        .min(2, "Informe a cidade da conta PIX.")
        .max(40)
        .transform((v) => v.toUpperCase()),
    }),
  }),
  demoData: z.boolean().default(true),
});

const addressSchema = z.object({
  cep: z
    .string()
    .transform((value) => onlyDigits(value))
    .refine((value) => value.length === 8, "Informe um CEP válido com 8 dígitos."),
  street: z.string().trim().min(2, "Informe a rua.").max(140),
  number: z.string().trim().min(1, "Informe o número.").max(30),
  complement: z.string().trim().max(100).default(""),
  neighborhoodName: z.string().trim().min(2, "Informe o bairro.").max(100),
  city: z.string().trim().min(2, "Informe a cidade.").max(80),
  state: z.string().trim().length(2, "UF inválida.").transform((v) => v.toUpperCase()),
  reference: z.string().trim().max(160).default(""),
});

export const createOrderSchema = z
  .object({
    customer: z.object({
      name: z.string().trim().min(2, "Informe seu nome completo.").max(90, "Nome muito longo."),
      phone: z
        .string()
        .transform((value) => onlyDigits(value))
        .refine((value) => value.length >= 10 && value.length <= 11, "Informe um WhatsApp com DDD."),
    }),
    fulfillment: z.enum(FULFILLMENTS),
    zoneId: z.number().int().positive().nullable().default(null),
    address: addressSchema.nullable().default(null),
    paymentMethod: z.enum(PAYMENT_METHODS),
    changeForCents: z.number().int().min(0).max(999990).nullable().default(null),
    cardType: z.enum(["debit", "credit"]).nullable().default(null),
    notes: z.string().trim().max(400, "Observação muito longa.").default(""),
    items: z
      .array(
        z.object({
          productId: z.number().int().positive(),
          quantity: z.number().int().min(1, "Quantidade inválida.").max(50, "Quantidade máxima por item: 50."),
          notes: z.string().trim().max(160, "Observação do item muito longa.").default(""),
          optionIds: z.array(z.number().int().positive()).max(30).default([]),
        }),
      )
      .min(1, "Sua sacola está vazia.")
      .max(60, "Pedido muito grande. Fale com a loja."),
  })
  .superRefine((order, ctx) => {
    if (order.fulfillment === "delivery") {
      if (!order.address) {
        ctx.addIssue({ code: "custom", message: "Informe o endereço de entrega.", path: ["address"] });
      }
      if (!order.zoneId) {
        ctx.addIssue({ code: "custom", message: "Escolha o bairro de entrega.", path: ["zoneId"] });
      }
    }
    if (order.fulfillment === "pickup") {
      const hasDeliveryData = order.zoneId !== null || order.address !== null;
      if (hasDeliveryData) {
        // Não é erro: apenas ignoramos os dados de entrega na retirada.
      }
    }
    if (order.paymentMethod === "card" && !order.cardType) {
      ctx.addIssue({ code: "custom", message: "Escolha débito ou crédito.", path: ["cardType"] });
    }
    if (order.paymentMethod !== "card" && order.cardType !== null) {
      ctx.addIssue({ code: "custom", message: "Tipo de cartão inválido para esta forma de pagamento.", path: ["cardType"] });
    }
    if (order.paymentMethod !== "cash" && order.changeForCents !== null) {
      ctx.addIssue({ code: "custom", message: "Troco só se aplica a pagamentos em dinheiro.", path: ["changeForCents"] });
    }
  });

export const statusUpdateSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  note: z.string().trim().max(240, "Observação muito longa.").default(""),
});

export const paymentActionSchema = z.object({
  action: z.enum(["confirm", "reject"]),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type ProductInput = z.infer<typeof productInputSchema>;
export type CategoryInput = z.infer<typeof categoryInputSchema>;
export type ZoneInput = z.infer<typeof zoneInputSchema>;
export type SettingsInput = z.infer<typeof settingsSchema>;
