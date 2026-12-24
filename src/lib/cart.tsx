import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { OrderItemOption } from "../../shared/types";
import { createId } from "./format";

export interface CartItem {
  key: string;
  productId: number;
  name: string;
  imageUrl: string | null;
  /** Preço unitário com os adicionais já somados (o servidor recalcula no checkout). */
  unitPriceCents: number;
  basePriceCents: number;
  optionIds: number[];
  options: OrderItemOption[];
  quantity: number;
  notes: string;
  includes: string;
}

export interface AddCartItemInput {
  productId: number;
  name: string;
  imageUrl: string | null;
  unitPriceCents: number;
  basePriceCents: number;
  optionIds: number[];
  options: OrderItemOption[];
  quantity: number;
  notes: string;
  includes: string;
}

interface CartContextValue {
  items: CartItem[];
  totalItems: number;
  subtotalCents: number;
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  addItem: (input: AddCartItemInput) => void;
  removeItem: (key: string) => void;
  setQuantity: (key: string, quantity: number) => void;
  clearCart: () => void;
}

const STORAGE_KEY = "mg_cart_v1";

const CartContext = createContext<CartContextValue | null>(null);

function itemSignature(item: { productId: number; optionIds: number[]; notes: string }): string {
  const options = [...new Set(item.optionIds)].sort((a, b) => a - b).join(",");
  return `${item.productId}|${options}|${item.notes.trim().toLowerCase()}`;
}

function sanitizeStoredItems(value: unknown): CartItem[] {
  if (!Array.isArray(value)) return [];
  const items: CartItem[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Partial<CartItem>;
    if (
      typeof item.key !== "string" ||
      typeof item.productId !== "number" ||
      typeof item.name !== "string" ||
      typeof item.unitPriceCents !== "number" ||
      typeof item.quantity !== "number" ||
      item.quantity < 1
    ) {
      continue;
    }
    items.push({
      key: item.key,
      productId: item.productId,
      name: item.name,
      imageUrl: typeof item.imageUrl === "string" ? item.imageUrl : null,
      unitPriceCents: item.unitPriceCents,
      basePriceCents: typeof item.basePriceCents === "number" ? item.basePriceCents : item.unitPriceCents,
      optionIds: Array.isArray(item.optionIds) ? item.optionIds.filter((id): id is number => typeof id === "number") : [],
      options: Array.isArray(item.options) ? item.options : [],
      quantity: Math.min(Math.floor(item.quantity), 50),
      notes: typeof item.notes === "string" ? item.notes : "",
      includes: typeof item.includes === "string" ? item.includes : "",
    });
  }
  return items;
}

function readStoredItems(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return sanitizeStoredItems(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(readStoredItems);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Armazenamento indisponível (navegação privada etc.) — segue só em memória.
    }
  }, [items]);

  const openCart = useCallback(() => setIsOpen(true), []);
  const closeCart = useCallback(() => setIsOpen(false), []);

  const addItem = useCallback((input: AddCartItemInput) => {
    const sortedOptions = [...new Set(input.optionIds)].sort((a, b) => a - b);
    const signature = itemSignature({
      productId: input.productId,
      optionIds: sortedOptions,
      notes: input.notes,
    });
    setItems((current) => {
      const existing = current.find((item) => itemSignature(item) === signature);
      if (existing) {
        return current.map((item) =>
          item.key === existing.key ? { ...item, quantity: Math.min(50, item.quantity + input.quantity) } : item,
        );
      }
      const next: CartItem = {
        key: createId(),
        productId: input.productId,
        name: input.name,
        imageUrl: input.imageUrl,
        unitPriceCents: input.unitPriceCents,
        basePriceCents: input.basePriceCents,
        optionIds: sortedOptions,
        options: input.options,
        quantity: Math.min(50, input.quantity),
        notes: input.notes.trim(),
        includes: input.includes,
      };
      return [...current, next];
    });
  }, []);

  const removeItem = useCallback((key: string) => {
    setItems((current) => current.filter((item) => item.key !== key));
  }, []);

  const setQuantity = useCallback((key: string, quantity: number) => {
    setItems((current) =>
      quantity <= 0
        ? current.filter((item) => item.key !== key)
        : current.map((item) => (item.key === key ? { ...item, quantity: Math.min(50, Math.floor(quantity)) } : item)),
    );
  }, []);

  const clearCart = useCallback(() => setItems([]), []);

  const value = useMemo<CartContextValue>(() => {
    const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);
    const subtotalCents = items.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0);
    return { items, totalItems, subtotalCents, isOpen, openCart, closeCart, addItem, removeItem, setQuantity, clearCart };
  }, [items, isOpen, openCart, closeCart, addItem, removeItem, setQuantity, clearCart]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

// O hook fica no mesmo arquivo do provider de propósito: é um par coeso e usado em toda a loja.
// eslint-disable-next-line react-refresh/only-export-components
export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart precisa estar dentro de <CartProvider>.");
  return context;
}
