import { ImagePlus, Layers, Loader2, Plus, Trash2, X } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import type { CategoryDto, ProductDto } from "../../shared/types";
import { Button, Field, Input, Modal, Select, Textarea, Toggle } from "../components/ui";
import { ApiError, createProduct, updateProduct, uploadProductImage, type OptionGroupInput, type ProductInput } from "../lib/api";
import { centsToInput, cn, createId, formatBRL, parseCurrencyToCents } from "../lib/format";

const EXAMPLE_IMAGES: Array<{ label: string; url: string }> = [
  { label: "Quentinha de carne assada", url: "/images/quentinha-carne-assada.jpg" },
  { label: "Quentinha de frango empanado", url: "/images/quentinha-frango-empanado.jpg" },
  { label: "Quentinha de costelinha suína", url: "/images/quentinha-costelinha-suina.jpg" },
  { label: "Quentinha de costela com batata", url: "/images/quentinha-costela-com-batata.jpg" },
  { label: "Quentinha com feijão mexicano", url: "/images/quentinha-feijao-mexicano.jpg" },
  { label: "Combo", url: "/images/combo.jpg" },
  { label: "Porção de batata", url: "/images/porcao-batata.jpg" },
  { label: "Porção de mandioca", url: "/images/porcao-mandioca.jpg" },
  { label: "Refrigerante", url: "/images/refrigerante.jpg" },
  { label: "Suco de laranja", url: "/images/suco-laranja.jpg" },
  { label: "Água mineral", url: "/images/agua.jpg" },
  { label: "Pudim", url: "/images/sobremesa-pudim.jpg" },
  { label: "Mousse de maracujá", url: "/images/sobremesa-mousse.jpg" },
  { label: "Foto principal (hero)", url: "/images/hero-quentinha.jpg" },
];

interface EditOption {
  key: string;
  name: string;
  price: string;
  active: boolean;
}

interface EditGroup {
  key: string;
  name: string;
  minSelected: number;
  maxSelected: number;
  options: EditOption[];
}

function groupsFromProduct(product: ProductDto | null): EditGroup[] {
  if (!product) return [];
  return product.optionGroups.map((group) => ({
    key: createId(),
    name: group.name,
    minSelected: group.minSelected,
    maxSelected: group.maxSelected,
    options: group.options.map((option) => ({
      key: createId(),
      name: option.name,
      price: centsToInput(option.priceCents),
      active: option.active,
    })),
  }));
}

function ProductForm({ product, categories, onClose, onSaved }: { product: ProductDto | null; categories: CategoryDto[]; onClose: () => void; onSaved: (product: ProductDto) => void }) {
  const [name, setName] = useState(product?.name ?? "");
  const [categoryId, setCategoryId] = useState<number>(product?.categoryId ?? categories[0]?.id ?? 0);
  const [description, setDescription] = useState(product?.description ?? "");
  const [price, setPrice] = useState(product ? centsToInput(product.priceCents) : "");
  const [promoPrice, setPromoPrice] = useState(product?.promoPriceCents ? centsToInput(product.promoPriceCents) : "");
  const [includes, setIncludes] = useState(product?.includes ?? "");
  const [imageUrl, setImageUrl] = useState(product?.imageUrl ?? "");
  const [imageTab, setImageTab] = useState<"upload" | "url" | "examples">("upload");
  const [active, setActive] = useState(product?.active ?? true);
  const [available, setAvailable] = useState(product?.available ?? true);
  const [featured, setFeatured] = useState(product?.featured ?? false);
  const [sortOrder, setSortOrder] = useState(String(product?.sortOrder ?? 0));
  const [groups, setGroups] = useState<EditGroup[]>(() => groupsFromProduct(product));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const priceCents = parseCurrencyToCents(price);
  const promoPriceCents = promoPrice.trim() ? parseCurrencyToCents(promoPrice) : null;

  async function handleFile(file: File | undefined) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Formato inválido. Envie uma imagem JPG, PNG ou WebP.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("A imagem é muito grande. Envie arquivos de até 5 MB.");
      return;
    }
    setUploading(true);
    try {
      const { url } = await uploadProductImage(file);
      setImageUrl(url);
      toast.success("Imagem enviada!");
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível enviar a imagem.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function addGroup() {
    setGroups((current) => [
      ...current,
      { key: createId(), name: "", minSelected: 0, maxSelected: 1, options: [{ key: createId(), name: "", price: "", active: true }] },
    ]);
  }

  function updateGroup(key: string, patch: Partial<EditGroup>) {
    setGroups((current) => current.map((group) => (group.key === key ? { ...group, ...patch } : group)));
  }

  function removeGroup(key: string) {
    setGroups((current) => current.filter((group) => group.key !== key));
  }

  function addOption(groupKey: string) {
    setGroups((current) =>
      current.map((group) =>
        group.key === groupKey ? { ...group, options: [...group.options, { key: createId(), name: "", price: "", active: true }] } : group,
      ),
    );
  }

  function updateOption(groupKey: string, optionKey: string, patch: Partial<EditOption>) {
    setGroups((current) =>
      current.map((group) =>
        group.key === groupKey
          ? { ...group, options: group.options.map((option) => (option.key === optionKey ? { ...option, ...patch } : option)) }
          : group,
      ),
    );
  }

  function removeOption(groupKey: string, optionKey: string) {
    setGroups((current) =>
      current.map((group) => (group.key === groupKey ? { ...group, options: group.options.filter((option) => option.key !== optionKey) } : group)),
    );
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      toast.error("Informe o nome do produto.");
      return;
    }
    if (!categoryId) {
      toast.error("Escolha uma categoria.");
      return;
    }
    if (!price.trim() || priceCents <= 0) {
      toast.error("Informe um preço de venda maior que zero.");
      return;
    }
    if (promoPriceCents !== null) {
      if (promoPriceCents <= 0) {
        toast.error("O preço promocional deve ser maior que zero. Deixe em branco se não houver promoção.");
        return;
      }
      if (promoPriceCents >= priceCents) {
        toast.error("O preço promocional deve ser menor que o preço normal.");
        return;
      }
    }

    const optionGroups: OptionGroupInput[] = [];
    for (const [groupIndex, group] of groups.entries()) {
      const groupName = group.name.trim();
      if (groupName.length < 2) {
        toast.error(`Informe o nome do grupo de opções ${groupIndex + 1}.`);
        return;
      }
      const minSelected = Math.max(0, Math.min(20, Math.floor(Number(group.minSelected) || 0)));
      const maxSelected = Math.max(1, Math.min(20, Math.floor(Number(group.maxSelected) || 1)));
      if (minSelected > maxSelected) {
        toast.error(`Em "${groupName}", o mínimo de escolhas não pode ser maior que o máximo.`);
        return;
      }
      if (minSelected > group.options.length) {
        toast.error(`Em "${groupName}", o mínimo de escolhas é maior que o número de opções.`);
        return;
      }
      if (group.options.length === 0) {
        toast.error(`Adicione pelo menos uma opção em "${groupName}".`);
        return;
      }
      const options = [];
      for (const [optionIndex, option] of group.options.entries()) {
        const optionName = option.name.trim();
        if (optionName.length < 2) {
          toast.error(`Informe o nome da opção ${optionIndex + 1} de "${groupName}".`);
          return;
        }
        options.push({
          name: optionName,
          priceCents: parseCurrencyToCents(option.price),
          active: option.active,
          sortOrder: optionIndex + 1,
        });
      }
      optionGroups.push({ name: groupName, minSelected, maxSelected, sortOrder: groupIndex + 1, options });
    }

    const input: ProductInput = {
      categoryId,
      name: cleanName,
      description: description.trim(),
      priceCents,
      promoPriceCents,
      imageUrl: imageUrl.trim() || null,
      includes: includes.trim(),
      active,
      available,
      featured,
      sortOrder: Math.max(0, Math.floor(Number(sortOrder) || 0)),
      optionGroups,
    };

    setSaving(true);
    try {
      const saved = product ? await updateProduct(product.id, input) : await createProduct(input);
      toast.success(product ? "Produto atualizado!" : "Produto adicionado ao cardápio!");
      onSaved(saved);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível salvar o produto. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="space-y-5 px-5 py-5 sm:px-6">
        {/* Dados principais */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome do produto" htmlFor="product-name" required className="sm:col-span-2">
            <Input id="product-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder="Ex.: Quentinha de Frango Grelhado" />
          </Field>
          <Field label="Categoria" htmlFor="product-category" required>
            <Select id="product-category" value={categoryId} onChange={(event) => setCategoryId(Number(event.target.value))}>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                  {category.active ? "" : " (categoria oculta)"}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Ordem de exibição" htmlFor="product-order" hint="Menor número aparece primeiro.">
            <Input id="product-order" type="number" min={0} max={999} value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} />
          </Field>
          <Field label="Descrição" htmlFor="product-description" className="sm:col-span-2" hint="Aparece no cardápio e na sacola. Seja breve e apetitoso!">
            <Textarea id="product-description" rows={2} maxLength={320} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Ex.: Arroz soltinho, feijão temperado e filé de frango grelhado." />
          </Field>
          <Field label="Preço de venda (R$)" htmlFor="product-price" required>
            <Input id="product-price" inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value.replace(/[^\d.,]/g, ""))} placeholder="12,00" />
          </Field>
          <Field label="Preço promocional (R$)" htmlFor="product-promo" hint="Opcional. Deixe em branco se não houver promoção.">
            <Input id="product-promo" inputMode="decimal" value={promoPrice} onChange={(event) => setPromoPrice(event.target.value.replace(/[^\d.,]/g, ""))} placeholder="Ex.: 10,00" />
          </Field>
          <Field
            label="Itens inclusos / acompanhamentos"
            htmlFor="product-includes"
            className="sm:col-span-2"
            hint='Texto exibido como selo no cardápio. Ex.: "Acompanha salada à parte, grátis". Itens com a palavra "salada" entram na comanda como inclusos de valor zero.'
          >
            <Input id="product-includes" value={includes} onChange={(event) => setIncludes(event.target.value)} maxLength={160} placeholder="Acompanha salada à parte, grátis" />
          </Field>
        </div>

        {priceCents > 0 ? (
          <p className="rounded-xl bg-surface-2 px-3.5 py-2.5 text-xs text-fg-soft">
            Preço selecionado: <strong className="font-bold text-heading">{formatBRL(promoPriceCents !== null && promoPriceCents < priceCents ? promoPriceCents : priceCents)}</strong>
            {promoPriceCents !== null && promoPriceCents < priceCents ? (
              <>
                {" "}
                <span className="line-through">{formatBRL(priceCents)}</span> em promoção
              </>
            ) : null}
            .
          </p>
        ) : null}

        {/* Imagem */}
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-sm font-semibold text-fg">Foto do produto</p>
          <div className="mt-3 flex flex-col gap-4 sm:flex-row">
            <div className="relative size-28 shrink-0 overflow-hidden rounded-2xl border border-line bg-surface-3">
              {imageUrl ? (
                <>
                  <img src={imageUrl} alt="Prévia da imagem do produto" className="size-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setImageUrl("")}
                    aria-label="Remover imagem"
                    className="absolute top-1 right-1 grid size-11 cursor-pointer place-items-center rounded-full bg-wine-950/75 text-cream-50 hover:bg-wine-950"
                  >
                    <X className="size-3.5" />
                  </button>
                </>
              ) : (
                <div className="grid size-full place-items-center text-brand-fg/35">
                  <ImagePlus className="size-8" />
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { value: "upload", label: "Enviar foto" },
                    { value: "url", label: "Usar URL" },
                    { value: "examples", label: "Fotos de exemplo" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => setImageTab(tab.value)}
                    aria-pressed={imageTab === tab.value}
                    className={cn(
                      "inline-flex min-h-11 cursor-pointer items-center rounded-full px-3.5 text-xs font-bold transition-colors",
                      imageTab === tab.value ? "bg-primary text-cream-50" : "bg-surface-3 text-brand-fg hover:bg-accent-soft",
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {imageTab === "upload" ? (
                <div className="mt-3">
                  <input ref={fileInputRef} id="product-image-file" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => void handleFile(event.target.files?.[0])} />
                  <label
                    htmlFor="product-image-file"
                    className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-line-strong bg-page px-4 text-sm font-bold text-brand-fg transition-colors hover:border-gold-500 hover:bg-accent-soft/50"
                  >
                    {uploading ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
                    {uploading ? "Enviando..." : "Escolher arquivo"}
                  </label>
                  <p className="mt-1.5 text-xs text-fg-soft">JPG, PNG ou WebP, até 5 MB. A imagem fica salva no servidor da loja.</p>
                </div>
              ) : null}

              {imageTab === "url" ? (
                <div className="mt-3">
                  <Input value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} placeholder="https://... ou /images/arquivo.jpg" aria-label="URL da imagem" />
                  <p className="mt-1.5 text-xs text-fg-soft">Aceita links http(s) ou caminhos internos como /images/quentinha-frango.jpg.</p>
                </div>
              ) : null}

              {imageTab === "examples" ? (
                <div className="mt-3 grid max-h-40 grid-cols-4 gap-2 overflow-y-auto pr-1 sm:grid-cols-5">
                  {EXAMPLE_IMAGES.map((example) => (
                    <button
                      key={example.url}
                      type="button"
                      onClick={() => setImageUrl(example.url)}
                      title={example.label}
                      className={cn(
                        "aspect-square cursor-pointer overflow-hidden rounded-xl border-2 transition-all",
                        imageUrl === example.url ? "border-gold-500 ring-2 ring-gold-400/40" : "border-transparent hover:border-gold-400",
                      )}
                    >
                      <img src={example.url} alt={example.label} className="size-full object-cover" loading="lazy" />
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* Disponibilidade */}
        <div className="grid gap-4 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-3">
          <Toggle checked={active} onChange={setActive} label="Exibir no cardápio" description="Se desligado, o produto fica oculto para os clientes." />
          <Toggle checked={available} onChange={setAvailable} label="Disponível para pedidos" description="Se desligado, aparece como esgotado/indisponível." />
          <Toggle checked={featured} onChange={setFeatured} label="Destaque na página inicial" description="Aparece na seção “queridinhos da casa”." />
        </div>

        {/* Opções */}
        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold text-fg">
                <Layers className="size-4 text-brand-fg" /> Grupos de opções e adicionais
              </p>
              <p className="mt-1 text-xs leading-relaxed text-fg-soft">
                Opcional. Use para adicionais pagos (ex.: bacon, ovo) ou escolhas obrigatórias (ex.: sabor da bebida). A salada grátis já está em
                “Itens inclusos” e não precisa ser cadastrada aqui.
              </p>
            </div>
            <Button type="button" variant="soft" size="sm" onClick={addGroup}>
              <Plus className="size-4" /> Adicionar grupo
            </Button>
          </div>

          {groups.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-line px-4 py-4 text-center text-xs text-fg-soft">
              Nenhum grupo de opções. O cliente só poderá escolher quantidade e escrever observações.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              {groups.map((group, groupIndex) => (
                <div key={group.key} className="rounded-2xl border border-line bg-page p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold tracking-wider text-accent uppercase">Grupo {groupIndex + 1}</p>
                    <button
                      type="button"
                      onClick={() => removeGroup(group.key)}
                      className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-bold text-danger hover:bg-danger-soft"
                    >
                      <Trash2 className="size-3.5" /> Remover grupo
                    </button>
                  </div>
                  <div className="mt-2 grid gap-3 sm:grid-cols-[1fr_100px_100px]">
                    <Field label="Nome do grupo">
                      <Input value={group.name} onChange={(event) => updateGroup(group.key, { name: event.target.value })} maxLength={50} placeholder="Ex.: Adicionais, Escolha o sabor" />
                    </Field>
                    <Field label="Mínimo" hint="0 = opcional">
                      <Input
                        type="number"
                        min={0}
                        max={20}
                        value={group.minSelected}
                        onChange={(event) => updateGroup(group.key, { minSelected: Math.max(0, Number(event.target.value) || 0) })}
                      />
                    </Field>
                    <Field label="Máximo" hint="1 = escolha única">
                      <Input
                        type="number"
                        min={1}
                        max={20}
                        value={group.maxSelected}
                        onChange={(event) => updateGroup(group.key, { maxSelected: Math.max(1, Number(event.target.value) || 1) })}
                      />
                    </Field>
                  </div>

                  <div className="mt-3 space-y-2">
                    {group.options.map((option, optionIndex) => (
                      <div key={option.key} className="flex flex-wrap items-end gap-2 rounded-xl border border-line bg-surface p-2.5 sm:flex-nowrap">
                        <div className="min-w-0 flex-1 basis-full sm:basis-auto">
                          <label htmlFor={`option-name-${option.key}`} className="mb-1 block text-[11px] font-semibold text-fg-soft">
                            Opção {optionIndex + 1}
                          </label>
                          <Input
                            id={`option-name-${option.key}`}
                            value={option.name}
                            onChange={(event) => updateOption(group.key, option.key, { name: event.target.value })}
                            maxLength={50}
                            placeholder="Ex.: Bacon"
                          />
                        </div>
                        <div className="w-28 shrink-0">
                          <label htmlFor={`option-price-${option.key}`} className="mb-1 block text-[11px] font-semibold text-fg-soft">
                            Preço (R$)
                          </label>
                          <Input
                            id={`option-price-${option.key}`}
                            inputMode="decimal"
                            value={option.price}
                            onChange={(event) => updateOption(group.key, option.key, { price: event.target.value.replace(/[^\d.,]/g, "") })}
                            placeholder="0,00"
                          />
                        </div>
                        <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 px-1 text-xs font-semibold text-fg-soft">
                          <input type="checkbox" checked={option.active} onChange={(event) => updateOption(group.key, option.key, { active: event.target.checked })} className="size-4 cursor-pointer accent-[var(--color-wine-700)]" />
                          Ativo
                        </label>
                        <button
                          type="button"
                          onClick={() => removeOption(group.key, option.key)}
                          aria-label={`Remover opção ${optionIndex + 1}`}
                          disabled={group.options.length <= 1}
                          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl text-fg-soft transition-colors hover:bg-danger-soft hover:text-danger disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          <X className="size-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => addOption(group.key)}
                    className="mt-1 inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-xs font-bold text-brand-fg hover:text-accent"
                  >
                    <Plus className="size-3.5" /> Adicionar opção
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="sticky bottom-0 flex items-center justify-end gap-2.5 border-t border-line bg-surface/95 px-5 py-4 backdrop-blur-sm sm:px-6">
        <Button type="button" variant="outline" onClick={onClose} disabled={saving || uploading}>
          Cancelar
        </Button>
        <Button type="submit" loading={saving} disabled={saving || uploading}>
          {product ? "Salvar alterações" : "Adicionar produto"}
        </Button>
      </div>
    </form>
  );
}

export function ProductFormModal({
  open,
  product,
  categories,
  onClose,
  onSaved,
}: {
  open: boolean;
  product: ProductDto | null;
  categories: CategoryDto[];
  onClose: () => void;
  onSaved: (product: ProductDto) => void;
}) {
  return (
    <Modal
      open={open}
      onOpenChange={(value) => (value ? undefined : onClose())}
      size="xl"
      title={product ? "Editar produto" : "Novo produto"}
      description={product ? `Alterando “${product.name}”. As mudanças valem para os próximos pedidos.` : "Cadastre um novo item para o cardápio da loja."}
    >
      {open ? <ProductForm key={product?.id ?? "new"} product={product} categories={categories} onClose={onClose} onSaved={onSaved} /> : null}
    </Modal>
  );
}
