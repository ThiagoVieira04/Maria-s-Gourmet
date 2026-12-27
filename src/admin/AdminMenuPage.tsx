import { useMutation } from "@tanstack/react-query";
import { Eye, EyeOff, FolderPlus, Pencil, Plus, Search, Star, Trash2, UtensilsCrossed, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import type { CategoryDto, ProductDto } from "../../shared/types";
import { Button, ErrorState, Modal } from "../components/ui";
import { ApiError, deleteCategory, deleteProduct, updateProduct } from "../lib/api";
import { cn, formatBRL } from "../lib/format";
import { useAdminContext, useAdminRefresh, useAdminTitle } from "./admin-context";
import { CategoryFormModal } from "./CategoryFormModal";
import { ProductFormModal } from "./ProductFormModal";
import { productToInput } from "./product-utils";

type DeleteTarget = { kind: "product" | "category"; id: number; name: string };

export function AdminMenuPage() {
  useAdminTitle("Cardápio");
  const { bootstrap } = useAdminContext();
  const refresh = useAdminRefresh();
  const { products, categories } = bootstrap;

  const [tab, setTab] = useState<"products" | "categories">("products");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [productModal, setProductModal] = useState<{ open: boolean; product: ProductDto | null }>({ open: false, product: null });
  const [categoryModal, setCategoryModal] = useState<{ open: boolean; category: CategoryDto | null }>({ open: false, category: null });
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);

  const toggleMutation = useMutation({
    mutationFn: async (input: { product: ProductDto; patch: Partial<Pick<ProductDto, "available" | "active" | "featured">> }) => {
      const payload = { ...productToInput(input.product), ...input.patch };
      return updateProduct(input.product.id, payload);
    },
    onSuccess: (updated) => {
      toast.success(
        updated.available
          ? `${updated.name} está disponível para pedidos.`
          : `${updated.name} foi marcado como indisponível.`,
      );
      void refresh();
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível atualizar o produto.");
    },
  });

  const productsByCategory = useMemo(() => {
    const query = search
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
    return categories
      .map((category) => ({
        category,
        products: products.filter((product) => {
          if (product.categoryId !== category.id) return false;
          if (categoryFilter !== "all" && String(category.id) !== categoryFilter) return false;
          if (!query) return true;
          const haystack = `${product.name} ${product.description} ${product.includes}`
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase();
          return haystack.includes(query);
        }),
      }))
      .filter((entry) => entry.products.length > 0);
  }, [categories, products, search, categoryFilter]);

  const visibleProductCount = productsByCategory.reduce((sum, entry) => sum + entry.products.length, 0);

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.kind === "product") await deleteProduct(deleteTarget.id);
      else await deleteCategory(deleteTarget.id);
      toast.success(deleteTarget.kind === "product" ? "Produto excluído." : "Categoria excluída.");
      setDeleteTarget(null);
      await refresh();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível excluir. Tente novamente.");
    } finally {
      setDeleting(false);
    }
  }

  async function handleProductSaved() {
    setProductModal({ open: false, product: null });
    await refresh();
  }

  async function handleCategorySaved() {
    setCategoryModal({ open: false, category: null });
    await refresh();
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold tracking-[0.2em] text-accent uppercase">Catálogo</p>
          <h1 className="mt-0.5 font-display text-3xl font-semibold text-heading">Cardápio</h1>
          <p className="mt-1 text-sm text-fg-soft">
            {products.length} {products.length === 1 ? "produto cadastrado" : "produtos cadastrados"} em {categories.length}{" "}
            {categories.length === 1 ? "categoria" : "categorias"}. As alterações valem para os próximos pedidos.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="bg-surface" onClick={() => setCategoryModal({ open: true, category: null })}>
            <FolderPlus className="size-4" /> Nova categoria
          </Button>
          <Button onClick={() => setProductModal({ open: true, product: null })} disabled={categories.length === 0}>
            <Plus className="size-4" /> Novo produto
          </Button>
        </div>
      </div>

      {/* Abas */}
      <div className="mt-5 inline-flex rounded-2xl border border-line bg-surface p-1 shadow-sm">
        {(
          [
            { value: "products", label: `Produtos (${products.length})` },
            { value: "categories", label: `Categorias (${categories.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setTab(item.value)}
            aria-pressed={tab === item.value}
            className={cn(
              "inline-flex min-h-11 cursor-pointer items-center rounded-xl px-4 py-2 text-sm font-bold transition-colors",
              tab === item.value ? "bg-primary text-cream-50 shadow-sm" : "text-brand-fg hover:bg-primary-soft",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "products" ? (
        <>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-fg-soft/60" aria-hidden />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar produto por nome ou descrição"
                aria-label="Buscar produto"
                className="h-11 w-full rounded-2xl border border-line bg-surface pr-12 pl-10 text-sm text-fg placeholder:text-fg-soft/85 focus:border-gold-500 focus:ring-2 focus:ring-gold-400/35 focus:outline-none"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Limpar busca"
                  className="absolute top-1/2 right-0.5 grid size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-fg-soft hover:bg-primary-soft"
                >
                  <X className="size-4" />
                </button>
              ) : null}
            </div>
            <select
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              aria-label="Filtrar por categoria"
              className="h-11 cursor-pointer rounded-2xl border border-line bg-surface px-3.5 pr-8 text-sm font-semibold text-fg focus:border-gold-500 focus:ring-2 focus:ring-gold-400/35 focus:outline-none sm:w-56"
            >
              <option value="all">Todas as categorias</option>
              {categories.map((category) => (
                <option key={category.id} value={String(category.id)}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>

          {visibleProductCount === 0 ? (
            <div className="mt-5 flex flex-col items-center gap-3 rounded-3xl border border-dashed border-line-strong bg-surface px-6 py-14 text-center">
              <div className="grid size-14 place-items-center rounded-full bg-primary-soft text-brand-fg">
                <UtensilsCrossed className="size-6" />
              </div>
              <h2 className="font-display text-xl font-semibold text-heading">
                {products.length === 0 ? "Seu cardápio está vazio" : "Nenhum produto encontrado"}
              </h2>
              <p className="max-w-sm text-sm leading-relaxed text-fg-soft">
                {products.length === 0
                  ? "Crie a primeira categoria e adicione os produtos que você vende."
                  : "Ajuste a busca ou o filtro de categoria para ver outros produtos."}
              </p>
              {products.length === 0 ? (
                <Button onClick={() => setProductModal({ open: true, product: null })} disabled={categories.length === 0}>
                  <Plus className="size-4" /> Novo produto
                </Button>
              ) : (
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearch("");
                    setCategoryFilter("all");
                  }}
                >
                  Limpar filtros
                </Button>
              )}
            </div>
          ) : (
            <div className="mt-5 space-y-6">
              {productsByCategory.map(({ category, products: list }) => (
                <section key={category.id}>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-xl font-semibold text-heading">{category.name}</h2>
                    <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-bold text-brand-fg">{list.length}</span>
                    {!category.active ? (
                      <span className="rounded-full bg-ink/10 px-2 py-0.5 text-[11px] font-bold text-fg-soft">Categoria oculta</span>
                    ) : null}
                  </div>
                  <ul className="mt-3 space-y-3">
                    {list.map((product) => {
                      const toggling = toggleMutation.isPending && toggleMutation.variables?.product.id === product.id;
                      return (
                        <li key={product.id} className="rounded-2xl border border-line bg-surface p-3.5 shadow-[var(--shadow-card)] sm:p-4">
                          <div className="flex gap-3.5">
                            <div className="size-17 shrink-0 overflow-hidden rounded-xl bg-surface-3 sm:size-20">
                              {product.imageUrl ? (
                                <img src={product.imageUrl} alt="" className="size-full object-cover" loading="lazy" />
                              ) : (
                                <div className="grid size-full place-items-center font-display text-xl font-semibold text-brand-fg/35">
                                  {product.name.slice(0, 1)}
                                </div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                                <div className="min-w-0">
                                  <h3 className="font-display text-base leading-snug font-semibold text-heading sm:text-lg">{product.name}</h3>
                                  <div className="mt-1 flex flex-wrap gap-1.5">
                                    {product.featured ? (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent-strong">
                                        <Star className="size-3" /> Destaque
                                      </span>
                                    ) : null}
                                    {product.promoPriceCents !== null && product.promoPriceCents < product.priceCents ? (
                                      <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-cream-50">Promoção</span>
                                    ) : null}
                                    {!product.available ? (
                                      <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger">Esgotado / indisponível</span>
                                    ) : null}
                                    {!product.active ? (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-ink/10 px-2 py-0.5 text-[10px] font-bold text-fg-soft">
                                        <EyeOff className="size-3" /> Oculto no cardápio
                                      </span>
                                    ) : null}
                                    {product.optionGroups.length > 0 ? (
                                      <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[10px] font-bold text-fg-soft">
                                        {product.optionGroups.length} {product.optionGroups.length === 1 ? "grupo de opções" : "grupos de opções"}
                                      </span>
                                    ) : null}
                                  </div>
                                </div>
                                <div className="shrink-0 text-right">
                                  {product.promoPriceCents !== null && product.promoPriceCents < product.priceCents ? (
                                    <p className="text-[11px] text-fg-soft line-through">{formatBRL(product.priceCents)}</p>
                                  ) : null}
                                  <p className="text-base font-extrabold text-heading">{formatBRL(product.promoPriceCents ?? product.priceCents)}</p>
                                </div>
                              </div>
                              {product.description ? <p className="mt-1.5 line-clamp-1 text-xs text-fg-soft">{product.description}</p> : null}
                              {product.includes ? <p className="mt-1 line-clamp-1 text-[11px] font-semibold text-success">{product.includes}</p> : null}
                            </div>
                          </div>

                          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-dashed border-line pt-3">
                            <button
                              type="button"
                              disabled={toggling}
                              onClick={() => toggleMutation.mutate({ product, patch: { available: !product.available } })}
                              className={cn(
                                "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition-colors disabled:cursor-wait disabled:opacity-60",
                                product.available ? "bg-success-soft text-success hover:bg-success-soft/70" : "bg-danger-soft text-danger hover:bg-danger-soft/70",
                              )}
                            >
                              {product.available ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
                              {product.available ? "Disponível" : "Indisponível"}
                            </button>
                            <button
                              type="button"
                              disabled={toggling}
                              onClick={() => toggleMutation.mutate({ product, patch: { active: !product.active } })}
                              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full bg-surface-3 px-3.5 text-xs font-bold text-brand-fg transition-colors hover:bg-surface-3 disabled:cursor-wait disabled:opacity-60"
                            >
                              {product.active ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
                              {product.active ? "Exibido" : "Oculto"}
                            </button>
                            <button
                              type="button"
                              disabled={toggling}
                              onClick={() => toggleMutation.mutate({ product, patch: { featured: !product.featured } })}
                              className={cn(
                                "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition-colors disabled:cursor-wait disabled:opacity-60",
                                product.featured ? "bg-accent-soft text-accent-strong hover:bg-accent-soft/70" : "bg-surface-3 text-brand-fg hover:bg-surface-3",
                              )}
                            >
                              <Star className="size-3.5" /> {product.featured ? "Em destaque" : "Destacar"}
                            </button>
                            <span className="ml-auto flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setProductModal({ open: true, product })}
                                className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-bold text-brand-fg transition-colors hover:bg-primary hover:text-cream-50"
                              >
                                <Pencil className="size-3.5" /> Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget({ kind: "product", id: product.id, name: product.name })}
                                aria-label={`Excluir ${product.name}`}
                                className="grid size-11 cursor-pointer place-items-center rounded-xl border border-danger-line bg-surface text-danger transition-colors hover:bg-red-600 hover:text-white"
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="mt-5">
          {categories.length === 0 ? (
            <ErrorState title="Nenhuma categoria" message="Crie uma categoria para começar a montar o cardápio." />
          ) : (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {categories.map((category) => {
                const count = products.filter((product) => product.categoryId === category.id).length;
                return (
                  <li key={category.id} className="flex flex-col rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-card)]">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="font-display text-lg leading-tight font-semibold text-heading">{category.name}</h3>
                        <p className="mt-0.5 text-[11px] font-semibold text-fg-soft">/{category.slug} • ordem {category.sortOrder}</p>
                      </div>
                      <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
                        {category.active ? (
                          <span className="rounded-full bg-success-soft px-2 py-0.5 text-[10px] font-bold text-success">Visível</span>
                        ) : (
                          <span className="rounded-full bg-ink/10 px-2 py-0.5 text-[10px] font-bold text-fg-soft">Oculta</span>
                        )}
                      </div>
                    </div>
                    {category.description ? <p className="mt-2 text-sm leading-relaxed text-fg-soft">{category.description}</p> : null}
                    <p className="mt-2 text-xs font-bold text-brand-fg">
                      {count} {count === 1 ? "produto" : "produtos"}
                    </p>
                    <div className="mt-3 flex items-center gap-2 border-t border-dashed border-line pt-3">
                      <button
                        type="button"
                        onClick={() => setCategoryModal({ open: true, category })}
                        className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-bold text-brand-fg transition-colors hover:bg-primary hover:text-cream-50"
                      >
                        <Pencil className="size-3.5" /> Editar
                      </button>
                      <button
                        type="button"
                        disabled={count > 0}
                        title={count > 0 ? "Mova ou exclua os produtos antes de remover a categoria." : "Excluir categoria"}
                        onClick={() => setDeleteTarget({ kind: "category", id: category.id, name: category.name })}
                        className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-danger-line bg-surface px-3.5 text-xs font-bold text-danger transition-colors hover:bg-red-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-surface disabled:hover:text-danger"
                      >
                        <Trash2 className="size-3.5" /> Excluir
                      </button>
                      {count > 0 ? <span className="text-[11px] text-fg-soft">Possui produtos</span> : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      <ProductFormModal
        open={productModal.open}
        product={productModal.product}
        categories={categories}
        onClose={() => setProductModal({ open: false, product: null })}
        onSaved={() => void handleProductSaved()}
      />

      <CategoryFormModal
        open={categoryModal.open}
        category={categoryModal.category}
        onClose={() => setCategoryModal({ open: false, category: null })}
        onSaved={() => void handleCategorySaved()}
      />

      <Modal
        open={deleteTarget !== null}
        onOpenChange={(open) => (open ? undefined : setDeleteTarget(null))}
        size="sm"
        title={deleteTarget?.kind === "product" ? "Excluir produto?" : "Excluir categoria?"}
        description={
          deleteTarget?.kind === "product"
            ? "O produto sai do cardápio na hora. Pedidos já feitos mantêm o histórico e os valores."
            : "A categoria será removida. Só é possível excluir categorias sem produtos."
        }
        footer={
          <div className="flex justify-end gap-2.5">
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={() => void confirmDelete()} loading={deleting}>
              <Trash2 className="size-4" /> Excluir {deleteTarget?.kind === "product" ? "produto" : "categoria"}
            </Button>
          </div>
        }
      >
        <div className="px-5 py-5 text-sm text-fg-soft">
          Você está prestes a excluir <strong className="font-bold text-heading">{deleteTarget?.name}</strong>. Essa ação não pode ser
          desfeita.
        </div>
      </Modal>
    </div>
  );
}
