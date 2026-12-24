import type { ProductDto } from "../../shared/types";
import type { ProductInput } from "../lib/api";

/** Converte o produto salvo no formato aceito pela API (para edições rápidas, como ativar/desativar). */
export function productToInput(product: ProductDto): ProductInput {
  return {
    categoryId: product.categoryId,
    name: product.name,
    description: product.description,
    priceCents: product.priceCents,
    promoPriceCents: product.promoPriceCents,
    imageUrl: product.imageUrl,
    includes: product.includes,
    active: product.active,
    available: product.available,
    featured: product.featured,
    sortOrder: product.sortOrder,
    optionGroups: product.optionGroups.map((group) => ({
      name: group.name,
      minSelected: group.minSelected,
      maxSelected: group.maxSelected,
      sortOrder: group.sortOrder,
      options: group.options.map((option) => ({
        name: option.name,
        priceCents: option.priceCents,
        active: option.active,
        sortOrder: option.sortOrder,
      })),
    })),
  };
}
