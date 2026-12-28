import * as Dialog from "@radix-ui/react-dialog";
import { Check, Minus, Plus, Salad, ShoppingBag, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import type { OptionGroupDto, ProductDto } from "../../shared/types";
import { announce } from "../lib/announce";
import { useCart } from "../lib/cart";
import { cn, formatBRL } from "../lib/format";
import { SmartImage } from "./SmartImage";
import { Button, useFocusReturn } from "./ui";

const MAX_NOTE = 160;

function noteChipsFor(product: ProductDto): string[] {
  const chips: string[] = [];
  if (/salada/i.test(product.includes)) chips.push("Sem salada");
  if (/acebolada/i.test(product.name)) chips.push("Sem cebola");
  if (/refrigerante/i.test(product.name)) chips.push("Cola", "Guaraná", "Laranja");
  if (/^combo/i.test(product.name)) chips.push("Quentinha acebolada", "Quentinha de frango");
  return chips;
}

export function ProductModal({
  product,
  storeOpen,
  closedMessage,
  onClose,
}: {
  product: ProductDto | null;
  storeOpen: boolean;
  closedMessage?: string;
  onClose: () => void;
}) {
  const { addItem, openCart } = useCart();
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState("");
  useFocusReturn(true);

  const basePrice = product ? (product.promoPriceCents ?? product.priceCents) : 0;
  const hasPromo = product ? product.promoPriceCents !== null && product.promoPriceCents < product.priceCents : false;

  const selectedOptions = useMemo(() => {
    if (!product) return [];
    const selected = new Set(selectedIds);
    const result: Array<{ group: string; optionId: number; name: string; priceCents: number }> = [];
    for (const group of product.optionGroups) {
      for (const option of group.options) {
        if (selected.has(option.id)) {
          result.push({ group: group.name, optionId: option.id, name: option.name, priceCents: option.priceCents });
        }
      }
    }
    return result;
  }, [product, selectedIds]);

  const unitPrice = basePrice + selectedOptions.reduce((sum, option) => sum + option.priceCents, 0);

  const groupsSatisfied = useMemo(() => {
    if (!product) return true;
    return product.optionGroups.every((group) => {
      const count = group.options.filter((option) => selectedIds.includes(option.id)).length;
      return count >= group.minSelected && count <= group.maxSelected;
    });
  }, [product, selectedIds]);

  if (!product) return null;

  const chips = noteChipsFor(product);
  const canAdd = product.available && storeOpen && groupsSatisfied;

  function countInGroup(group: OptionGroupDto): number {
    return group.options.filter((option) => selectedIds.includes(option.id)).length;
  }

  function toggleOption(group: OptionGroupDto, optionId: number) {
    const isSelected = selectedIds.includes(optionId);
    if (isSelected) {
      setSelectedIds((current) => current.filter((id) => id !== optionId));
      return;
    }
    const currentInGroup = countInGroup(group);
    if (currentInGroup >= group.maxSelected) {
      if (group.maxSelected === 1) {
        // Grupo de escolha única: troca automaticamente a opção marcada.
        setSelectedIds((current) => [
          ...current.filter((id) => !group.options.some((option) => option.id === id)),
          optionId,
        ]);
        return;
      }
      toast.info(`Escolha no máximo ${group.maxSelected} opções em "${group.name}".`);
      return;
    }
    setSelectedIds((current) => [...current, optionId]);
  }

  function toggleChip(chip: string) {
    const current = notes.trim();
    if (!current) {
      setNotes(chip);
      return;
    }
    if (current === chip) {
      setNotes("");
      return;
    }
    const parts = current
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.includes(chip)) {
      setNotes(parts.filter((part) => part !== chip).join(", "));
    } else {
      const next = `${current}, ${chip}`;
      if (next.length <= MAX_NOTE) setNotes(next);
    }
  }

  function handleAdd() {
    if (!canAdd) return;
    addItem({
      productId: product!.id,
      name: product!.name,
      imageUrl: product!.imageUrl,
      basePriceCents: basePrice,
      unitPriceCents: unitPrice,
      optionIds: selectedOptions.map((option) => option.optionId),
      options: selectedOptions.map((option) => ({ group: option.group, name: option.name, priceCents: option.priceCents })),
      quantity,
      notes: notes.trim(),
      includes: product!.includes,
    });
    const addedLabel = `${quantity} ${quantity === 1 ? "unidade" : "unidades"} de ${product!.name} ${quantity === 1 ? "adicionada" : "adicionadas"} à sacola.`;
    announce(addedLabel);
    toast.success(`${quantity}× ${product!.name} adicionado à sacola`, {
      description: formatBRL(unitPrice * quantity),
      action: { label: "Ver sacola", onClick: openCart },
    });
    onClose();
  }

  return (
    <Dialog.Root open onOpenChange={(open) => (open ? undefined : onClose())}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-wine-950/60 backdrop-blur-[2px] data-[state=open]:animate-fade-in" />
        <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[93dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-surface shadow-2xl outline-none data-[state=open]:animate-slide-up sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[90dvh] sm:max-w-xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl">
          <div className="relative shrink-0">
            <div className="aspect-[16/9] max-h-44 w-full overflow-hidden bg-surface-3 sm:max-h-60 [@media(max-height:520px)]:max-h-28">
              {product.imageUrl ? (
                <SmartImage src={product.imageUrl} alt={product.name} className="size-full object-cover" />
              ) : (
                <div className="grid size-full place-items-center bg-gradient-to-br from-accent-soft to-surface-3 font-display text-5xl font-semibold text-brand-fg/40">
                  {product.name.slice(0, 1)}
                </div>
              )}
            </div>
            <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-surface to-transparent" />
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Fechar"
                className="absolute top-3 right-3 grid size-11 cursor-pointer place-items-center rounded-full bg-surface/95 text-heading shadow-md transition-colors hover:bg-surface-2"
              >
                <X className="size-5" />
              </button>
            </Dialog.Close>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-5 sm:px-6">
            <div className="flex items-start justify-between gap-3">
              <Dialog.Title className="font-display text-2xl leading-tight font-semibold text-heading">{product.name}</Dialog.Title>
              {!product.available ? (
                <span className="mt-1 shrink-0 rounded-full bg-primary-soft px-2.5 py-1 text-[11px] font-bold text-brand-fg">
                  Indisponível
                </span>
              ) : null}
            </div>
            <Dialog.Description className="mt-1.5 text-sm leading-relaxed text-fg-soft">{product.description}</Dialog.Description>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {hasPromo ? (
                <span className="text-sm text-fg-soft line-through">{formatBRL(product.priceCents)}</span>
              ) : null}
              <span className="text-2xl font-extrabold tracking-tight text-heading">{formatBRL(basePrice)}</span>
              {hasPromo ? (
                <span className="rounded-full bg-primary px-2.5 py-1 text-[11px] font-bold text-cream-50">Promoção</span>
              ) : null}
            </div>

            {product.includes ? (
              <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-leaf-500/20 bg-success-soft/70 px-4 py-3">
                <Salad className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
                <div>
                  <p className="text-sm font-bold text-success">{product.includes}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-success">
                    Já vai inclusa no pedido, sem custo extra. Se não quiser, escreva “sem salada” na observação.
                  </p>
                </div>
              </div>
            ) : null}

            {product.optionGroups.length > 0 ? (
              <div className="mt-5 space-y-5">
                {product.optionGroups.map((group) => {
                  const count = countInGroup(group);
                  const missing = Math.max(0, group.minSelected - count);
                  return (
                    <fieldset key={group.id}>
                      <legend className="flex w-full items-center justify-between gap-3">
                        <span className="font-display text-lg font-semibold text-heading">{group.name}</span>
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-1 text-[11px] font-bold",
                            missing > 0 ? "bg-primary text-cream-50" : "bg-surface-3 text-fg-soft",
                          )}
                        >
                          {group.minSelected > 0 ? (missing > 0 ? `Obrigatório • escolha ${group.minSelected}` : "Obrigatório") : "Opcional"}
                          {" • "}
                          {group.maxSelected === 1 ? "1 opção" : `até ${group.maxSelected}`}
                        </span>
                      </legend>
                      <div className="mt-2.5 space-y-2">
                        {group.options.map((option) => {
                          const checked = selectedIds.includes(option.id);
                          const limitReached = !checked && count >= group.maxSelected && group.maxSelected > 1;
                          return (
                            <label
                              key={option.id}
                              className={cn(
                                "flex cursor-pointer items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 transition-all",
                                checked
                                  ? "border-gold-500 bg-accent-soft/60 shadow-[inset_0_0_0_1px_var(--color-gold-500)]"
                                  : "border-line bg-surface hover:border-gold-400/70",
                                limitReached && "cursor-not-allowed opacity-55",
                              )}
                            >
                              <span className="flex min-w-0 items-center gap-3">
                                <input
                                  type="checkbox"
                                  className="peer sr-only"
                                  checked={checked}
                                  onChange={() => toggleOption(group, option.id)}
                                  disabled={limitReached}
                                />
                                <span
                                  className={cn(
                                    "grid size-5 shrink-0 place-items-center rounded-md border transition-colors",
                                    checked ? "border-primary bg-primary text-cream-50" : "border-line-strong bg-surface",
                                  )}
                                  aria-hidden
                                >
                                  {checked ? <Check className="size-3.5" strokeWidth={3} /> : null}
                                </span>
                                <span className="text-sm font-semibold text-fg">{option.name}</span>
                              </span>
                              <span className="shrink-0 text-sm font-bold text-heading">
                                {option.priceCents > 0 ? `+ ${formatBRL(option.priceCents)}` : "Grátis"}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                      {missing > 0 ? (
                        <p className="mt-2 text-xs font-semibold text-brand-fg">
                          Escolha mais {missing} {missing === 1 ? "opção" : "opções"} para continuar.
                        </p>
                      ) : null}
                    </fieldset>
                  );
                })}
              </div>
            ) : null}

            <div className="mt-5">
              <label htmlFor="product-notes" className="block text-sm font-semibold text-fg">
                Alguma observação? <span className="font-normal text-fg-soft">(opcional)</span>
              </label>
              <div className="relative mt-1.5">
                <textarea
                  id="product-notes"
                  rows={2}
                  maxLength={MAX_NOTE}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Ex.: sem salada, sem cebola, pouco feijão..."
                  className="w-full resize-none rounded-xl border border-line bg-surface px-3.5 py-2.5 pr-14 text-[15px] leading-relaxed text-fg placeholder:text-fg-soft/85 focus:border-gold-500 focus:ring-2 focus:ring-gold-400/35 focus:outline-none"
                />
                <span className="absolute right-3 bottom-2.5 text-[11px] text-fg-soft">
                  {notes.length}/{MAX_NOTE}
                </span>
              </div>
              {chips.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {chips.map((chip) => {
                    const active = notes
                      .split(",")
                      .map((part) => part.trim())
                      .includes(chip);
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => toggleChip(chip)}
                        className={cn(
                          "inline-flex min-h-11 cursor-pointer items-center rounded-full border px-3.5 text-xs font-semibold transition-colors",
                          active
                            ? "border-primary bg-primary text-cream-50"
                            : "border-line bg-surface text-brand-fg hover:border-gold-500 hover:bg-accent-soft/60",
                        )}
                      >
                        {active ? "✓ " : "+ "}
                        {chip}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </div>

          <div className="shrink-0 border-t border-line bg-surface px-5 py-4 safe-bottom sm:px-6">
            {!storeOpen ? (
              <p className="mb-3 rounded-xl bg-danger-soft px-3 py-2 text-xs font-semibold text-danger">
                {closedMessage ?? "A loja está fechada no momento."}
              </p>
            ) : !product.available ? (
              <p className="mb-3 rounded-xl bg-accent-soft px-3 py-2 text-xs font-semibold text-accent-strong">
                Este item está indisponível hoje. Escolha outro sabor do cardápio.
              </p>
            ) : null}
            <div className="flex flex-col gap-2.5 min-[360px]:flex-row min-[360px]:items-center min-[360px]:gap-3">
              <div
                className="inline-flex h-12 shrink-0 items-center self-start rounded-full border border-line bg-surface min-[360px]:self-auto"
                role="group"
                aria-label={`Quantidade de ${product.name}`}
              >
                <button
                  type="button"
                  onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                  aria-label={`Diminuir quantidade de ${product.name}`}
                  disabled={quantity <= 1}
                  className="grid size-11 cursor-pointer place-items-center rounded-full text-brand-fg transition-colors hover:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <Minus className="size-4" />
                </button>
                <span className="w-7 text-center text-base font-extrabold text-fg tabular-nums" role="status" aria-live="polite">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((value) => Math.min(50, value + 1))}
                  aria-label={`Aumentar quantidade de ${product.name}`}
                  disabled={quantity >= 50}
                  className="grid size-11 cursor-pointer place-items-center rounded-full text-brand-fg transition-colors hover:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <Plus className="size-4" />
                </button>
              </div>
              <Button
                size="lg"
                variant="gold"
                className="h-12 w-full min-w-0 min-[360px]:w-auto min-[360px]:flex-1"
                onClick={handleAdd}
                disabled={!canAdd}
              >
                <ShoppingBag className="size-5" />
                {!product.available ? "Indisponível" : !storeOpen ? "Loja fechada" : groupsSatisfied ? `Adicionar • ${formatBRL(unitPrice * quantity)}` : "Escolha as opções"}
              </Button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
