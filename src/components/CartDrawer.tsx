import { Minus, Plus, ShoppingBag, Trash2, UtensilsCrossed } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { PublicStoreResponse } from "../../shared/types";
import { useCart, type CartItem } from "../lib/cart";
import { cn, formatBRL } from "../lib/format";
import { Button, Modal } from "./ui";

function CartLine({ item }: { item: CartItem }) {
  const { setQuantity, removeItem } = useCart();
  const paidOptions = item.options.filter((option) => option.priceCents > 0 || option.name !== "Salada à parte (incluída)");

  return (
    <li className="flex gap-3.5 py-4">
      <div className="size-20 shrink-0 overflow-hidden rounded-2xl bg-cream-200">
        {item.imageUrl ? (
          <img src={item.imageUrl} alt="" className="size-full object-cover" loading="lazy" />
        ) : (
          <div className="grid size-full place-items-center text-wine-500/40">
            <UtensilsCrossed className="size-7" />
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-display text-base leading-snug font-semibold text-wine-900">{item.name}</h3>
            {paidOptions.length > 0 ? (
              <p className="mt-0.5 text-xs leading-relaxed text-ink-soft">
                {paidOptions.map((option) => option.name).join(" • ")}
              </p>
            ) : null}
            {item.includes ? (
              <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-leaf-100 px-2 py-0.5 text-[11px] font-semibold text-leaf-600">
                {item.includes}
              </p>
            ) : null}
            {item.notes ? <p className="mt-1 text-xs text-ink-soft italic">Obs.: {item.notes}</p> : null}
          </div>
          <button
            type="button"
            onClick={() => removeItem(item.key)}
            aria-label={`Remover ${item.name}`}
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-ink-soft transition-colors hover:bg-red-50 hover:text-red-700"
          >
            <Trash2 className="size-4" />
          </button>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="inline-flex items-center rounded-full border border-wine-700/15 bg-white">
            <button
              type="button"
              onClick={() => setQuantity(item.key, item.quantity - 1)}
              aria-label="Diminuir quantidade"
              className="grid size-8 cursor-pointer place-items-center rounded-full text-wine-700 transition-colors hover:bg-wine-700/8"
            >
              <Minus className="size-3.5" />
            </button>
            <span className="w-7 text-center text-sm font-bold text-ink">{item.quantity}</span>
            <button
              type="button"
              onClick={() => setQuantity(item.key, item.quantity + 1)}
              aria-label="Aumentar quantidade"
              className="grid size-8 cursor-pointer place-items-center rounded-full text-wine-700 transition-colors hover:bg-wine-700/8"
            >
              <Plus className="size-3.5" />
            </button>
          </div>
          <p className="text-sm font-bold text-wine-900">{formatBRL(item.unitPriceCents * item.quantity)}</p>
        </div>
      </div>
    </li>
  );
}

export function CartDrawer({ store }: { store: PublicStoreResponse }) {
  const { items, totalItems, subtotalCents, isOpen, closeCart } = useCart();
  const navigate = useNavigate();
  const minOrder = store.settings.delivery.minOrderCents;
  const belowMin = minOrder > 0 && subtotalCents < minOrder;
  const closed = !store.state.isOpen;

  function goToCheckout() {
    closeCart();
    navigate("/checkout");
  }

  return (
    <Modal
      open={isOpen}
      onOpenChange={(open) => (open ? undefined : closeCart())}
      side="right"
      title="Sua sacola"
      description={totalItems > 0 ? `${totalItems} ${totalItems === 1 ? "item selecionado" : "itens selecionados"}` : "Ainda está vazia"}
      footer={
        items.length > 0 ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-ink-soft">Subtotal</span>
              <span className="text-lg font-bold text-wine-900">{formatBRL(subtotalCents)}</span>
            </div>
            <p className="-mt-1 text-xs text-ink-soft">
              {store.settings.delivery.enabled
                ? "Taxa de entrega calculada no checkout conforme o bairro."
                : "Retirada disponível — sem taxa."}
            </p>
            {closed ? (
              <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                A loja está fechada agora. Você pode voltar quando estivermos abertos para finalizar.
              </p>
            ) : null}
            {belowMin && !closed ? (
              <p className="rounded-xl bg-gold-100 px-3 py-2 text-xs font-semibold text-gold-700">
                Faltam {formatBRL(minOrder - subtotalCents)} para atingir o pedido mínimo de entrega (
                {formatBRL(minOrder)}). Você também pode escolher retirada no checkout.
              </p>
            ) : null}
            <Button size="lg" variant="primary" className="w-full" onClick={goToCheckout} disabled={closed || belowMin}>
              Ir para o checkout
            </Button>
            <button type="button" onClick={closeCart} className="w-full cursor-pointer py-1 text-sm font-semibold text-ink-soft hover:text-wine-700">
              Continuar escolhendo
            </button>
          </div>
        ) : null
      }
    >
      {items.length === 0 ? (
        <div className="flex h-full flex-col items-center justify-center gap-4 px-6 py-16 text-center">
          <div className="grid size-20 place-items-center rounded-full bg-wine-700/8 text-wine-700">
            <ShoppingBag className="size-8" />
          </div>
          <div>
            <h3 className="font-display text-xl font-semibold text-wine-900">Sua sacola está vazia</h3>
            <p className="mt-1 max-w-xs text-sm leading-relaxed text-ink-soft">
              Escolha sua quentinha favorita por R$ 12,00 — com salada à parte grátis.
            </p>
          </div>
          <Button
            variant="primary"
            onClick={() => {
              closeCart();
              navigate("/cardapio");
            }}
          >
            Ver o cardápio
          </Button>
        </div>
      ) : (
        <ul className={cn("divide-y divide-wine-700/8 px-5 sm:px-6")}>
          {items.map((item) => (
            <CartLine key={item.key} item={item} />
          ))}
        </ul>
      )}
    </Modal>
  );
}
