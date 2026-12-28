import type { HoursDay, StoreSettings } from "../shared/types";

export const SEED_HOURS: HoursDay[] = [
  { day: 0, closed: false, open: "11:00", close: "21:30" },
  { day: 1, closed: true, open: "11:00", close: "22:30" },
  { day: 2, closed: false, open: "11:00", close: "22:30" },
  { day: 3, closed: false, open: "11:00", close: "22:30" },
  { day: 4, closed: false, open: "11:00", close: "22:30" },
  { day: 5, closed: false, open: "11:00", close: "22:30" },
  { day: 6, closed: false, open: "11:00", close: "22:30" },
];

export const DEFAULT_SETTINGS: StoreSettings = {
  store: {
    name: "Maria's Gourmet",
    tagline: "Faça seu pedido pelo nosso link e receba no conforto do seu lar.",
    description:
      "Comida caseira feita com carinho em Piabetá. Quentinha completa por R$ 12, com salada à parte por conta da casa.",
    whatsapp: "",
    addressLine: "Piabetá, Magé — RJ",
    city: "Magé",
    state: "RJ",
    instagram: "",
  },
  hours: SEED_HOURS,
  manualStatus: "auto",
  delivery: {
    enabled: true,
    pickupEnabled: true,
    minOrderCents: 0,
    pickupAddress: "Piabetá, Magé/RJ",
    pickupInstructions: "Endereço completo de retirada informado pela loja após a confirmação do pedido.",
  },
  payments: {
    pixEnabled: true,
    cashEnabled: true,
    cardEnabled: true,
    pix: {
      keyType: "cpf",
      key: "01577749707",
      beneficiary: "Shirley Souza de Aguiar Cordeiro",
      city: "MAGE",
    },
  },
  demoData: true,
};

export interface SeedCategory {
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
}

/** O cardápio da loja tem apenas a categoria de quentinhas; outras categorias podem ser criadas no painel. */
export const SEED_CATEGORIES: SeedCategory[] = [
  {
    name: "Quentinhas",
    slug: "quentinhas",
    description: "Tamanho único, R$ 12. Todas acompanham salada à parte, grátis.",
    sortOrder: 1,
  },
];

export interface SeedProduct {
  categorySlug: string;
  name: string;
  description: string;
  priceCents: number;
  promoPriceCents?: number | null;
  imageUrl: string | null;
  includes: string;
  featured?: boolean;
  available?: boolean;
  sortOrder: number;
}

const SALADA = "Acompanha salada à parte, grátis";

export const SEED_PRODUCTS: SeedProduct[] = [
  {
    categorySlug: "quentinhas",
    name: "Quentinha de Carne Assada",
    description: "Arroz soltinho, feijão temperado, carne assada suculenta fatiada e farofa da casa.",
    priceCents: 1200,
    imageUrl: "/images/quentinha-carne-assada.jpg",
    includes: SALADA,
    featured: true,
    sortOrder: 1,
  },
  {
    categorySlug: "quentinhas",
    name: "Quentinha de Frango Empanado",
    description: "Arroz soltinho, feijão temperado, filé de frango empanado crocante e acompanhamento do dia.",
    priceCents: 1200,
    imageUrl: "/images/quentinha-frango-empanado.jpg",
    includes: SALADA,
    featured: true,
    sortOrder: 2,
  },
  {
    categorySlug: "quentinhas",
    name: "Quentinha de Costelinha Suína",
    description: "Arroz soltinho, feijão preto, costelinha suína dourada ao molho e farofa temperada.",
    priceCents: 1200,
    imageUrl: "/images/quentinha-costelinha-suina.jpg",
    includes: SALADA,
    featured: true,
    sortOrder: 3,
  },
  {
    categorySlug: "quentinhas",
    name: "Quentinha de Costela com Batata",
    description: "Arroz, feijão preto, costela bovina cozida com batatas macias, farofa, maionese e ovo cozido.",
    priceCents: 1200,
    imageUrl: "/images/quentinha-costela-com-batata.jpg",
    includes: SALADA,
    sortOrder: 4,
  },
  {
    categorySlug: "quentinhas",
    name: "Quentinha com Feijão Mexicano",
    description: "Arroz soltinho, feijão mexicano temperado especial da casa, farofa, ovo cozido e acompanhamentos do dia.",
    priceCents: 1200,
    imageUrl: "/images/quentinha-feijao-mexicano.jpg",
    includes: SALADA,
    sortOrder: 5,
  },
];

export interface SeedZone {
  name: string;
  feeCents: number;
  etaMinMinutes: number;
  etaMaxMinutes: number;
  sortOrder: number;
}

export const SEED_ZONES: SeedZone[] = [
  { name: "Piabetá — Centro e proximidades", feeCents: 500, etaMinMinutes: 35, etaMaxMinutes: 50, sortOrder: 1 },
  { name: "Piabetá — demais bairros", feeCents: 700, etaMinMinutes: 40, etaMaxMinutes: 60, sortOrder: 2 },
  { name: "Fragoso", feeCents: 900, etaMinMinutes: 50, etaMaxMinutes: 70, sortOrder: 3 },
  { name: "Santo Aleixo", feeCents: 1000, etaMinMinutes: 55, etaMaxMinutes: 75, sortOrder: 4 },
  { name: "Suruí", feeCents: 1000, etaMinMinutes: 60, etaMaxMinutes: 80, sortOrder: 5 },
  { name: "Vila Inhomirim", feeCents: 1000, etaMinMinutes: 60, etaMaxMinutes: 80, sortOrder: 6 },
];
