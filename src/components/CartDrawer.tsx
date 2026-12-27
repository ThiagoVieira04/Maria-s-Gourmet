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
      <div className="size-20 shrink-0 overflow-hidden rounded-2xl bg-surface-3">
        {item.imageUrl ? (
          <img src={item.imageUrl} alt="" className="size-full object-cover" loading="lazy" />
        ) : (
          <div className="grid size-full place-items-center text-fg-soft/70">
            <UtensilsCrossed className="size-7" aria-hidden />
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-display text-base leading-snug font-semibold text-heading">{item.name}</h3>
            {paidOptions.length > 0 ? (
              <p className="mt-0.5 text-xs leading-relaxed text-fg-soft">
                {paidOptions.map((option) => option.name).join(" • ")}
              </p>
            ) : null}
            {item.includes ? (
              <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-semibold text-success">
                {item.includes}
              </p>
            ) : null}
            {item.notes ? <p className="mt-1 text-xs text-fg-soft italic">Obs.: {item.notes}</p> : null}
          </div>
          <button
            type="button"
            onClick={() => removeItem(item.key)}
            aria-label={`Remover ${item.name} da sacola`}
            className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-fg-soft transition-colors hover:bg-danger-soft hover:text-danger"
          >
            <Trash2 className="size-4" />
          </button>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="inline-flex items-center rounded-full border border-line bg-surface" role="group" aria-label={`Quantidade de ${item.name}`}>
            <button
              type="button"
              onClick={() => setQuantity(item.key, item.quantity - 1)}
              aria-label={`Diminuir quantidade de ${item.name}`}
              className="grid size-11 cursor-pointer place-items-center rounded-full text-brand-fg transition-colors hover:bg-primary-soft"
            >
              <Minus className="size-4" />
            </button>
            <span className="w-6 text-center text-sm font-bold text-fg tabular-nums" aria-live="polite">
              {item.quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity(item.key, item.quantity + 1)}
              aria-label={`Aumentar quantidade de ${item.name}`}
              className="grid size-11 cursor-pointer place-items-center rounded-full text-brand-fg transition-colors hover:bg-primary-soft"
            >
              <Plus className="size-4" />
            </button>
          </div>
          <p className="text-sm font-bold text-heading">{formatBRL(item.unitPriceCents * item.quantity)}</p>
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
              <span className="text-fg-soft">Subtotal</span>
              <span className="text-lg font-bold text-heading">{formatBRL(subtotalCents)}</span>
            </div>
            <p className="-mt-1 text-xs text-fg-soft">
              {store.settings.delivery.enabled
                ? "Taxa de entrega calculada no checkout conforme o bairro."
                : "Retirada disponível — sem taxa."}
            </p>
            {closed ? (
              <p className="rounded-xl bg-danger-soft px-3 py-2 text-xs font-semibold text-danger">
                A loja está fechada agora. Você pode voltar quando estivermos abertos para finalizar.
              </p>
            ) : null}
            {belowMin && !closed ? (
              <p className="rounded-xl bg-accent-soft px-3 py-2 text-xs font-semibold text-accent-strong">
                Faltam {formatBRL(minOrder - subtotalCents)} para atingir o pedido mínimo de entrega (
                {formatBRL(minOrder)}). Você também pode escolher retirada no checkout.
              </p>
            ) : null}
            <Button size="lg" variant="primary" className="w-full" onClick={goToCheckout} disabled={closed || belowMin}>
              Ir para o checkout
            </Button>
            <button
              type="button"
              onClick={closeCart}
              className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center text-sm font-semibold text-fg-soft hover:text-brand-fg"
            >
              Continuar escolhendo
            </button>
          </div>
        ) : null
      }
    >
      {items.length === 0 ? (
        <div className="flex h-full flex-col items-center justify-center gap-4 px-6 py-16 text-center">
          <div className="grid size-20 place-items-center rounded-full bg-primary-soft text-brand-fg">
            <ShoppingBag className="size-8" />
          </div>
          <div>
            <h3 className="font-display text-xl font-semibold text-heading">Sua sacola está vazia</h3>
            <p className="mt-1 max-w-xs text-sm leading-relaxed text-fg-soft">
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
        <ul className={cn("divide-y divide-line px-5 sm:px-6")}>
          {items.map((item) => (
            <CartLine key={item.key} item={item} />
          ))}
        </ul>
      )}
    </Modal>
  );
}
