import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import type { CategoryDto } from "../../shared/types";
import { Button, Field, Input, Modal, Textarea, Toggle } from "../components/ui";
import { ApiError, createCategory, updateCategory, type CategoryInput } from "../lib/api";

function CategoryForm({ category, onClose, onSaved }: { category: CategoryDto | null; onClose: () => void; onSaved: (category: CategoryDto) => void }) {
  const [name, setName] = useState(category?.name ?? "");
  const [description, setDescription] = useState(category?.description ?? "");
  const [sortOrder, setSortOrder] = useState(String(category?.sortOrder ?? 0));
  const [active, setActive] = useState(category?.active ?? true);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) {
      toast.error("Informe o nome da categoria.");
      return;
    }
    const input: CategoryInput = {
      name: name.trim(),
      description: description.trim(),
      sortOrder: Math.max(0, Math.floor(Number(sortOrder) || 0)),
      active,
    };
    setSaving(true);
    try {
      const saved = category ? await updateCategory(category.id, input) : await createCategory(input);
      toast.success(category ? "Categoria atualizada!" : "Categoria criada!");
      onSaved(saved);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível salvar a categoria.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="space-y-4 px-5 py-5 sm:px-6">
        <Field label="Nome da categoria" htmlFor="category-name" required>
          <Input id="category-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={40} placeholder="Ex.: Quentinhas" autoFocus />
        </Field>
        <Field label="Descrição" htmlFor="category-description" hint="Aparece abaixo do título da seção no cardápio.">
          <Textarea id="category-description" rows={2} maxLength={180} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Ex.: Tamanho único, R$ 12. Todas acompanham salada à parte, grátis." />
        </Field>
        <div className="grid gap-4 sm:grid-cols-[140px_1fr] sm:items-end">
          <Field label="Ordem de exibição" htmlFor="category-order" hint="Menor aparece primeiro.">
            <Input id="category-order" type="number" min={0} max={999} value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} />
          </Field>
          <div className="rounded-xl border border-wine-700/10 bg-white px-3.5 py-3">
            <Toggle checked={active} onChange={setActive} label="Categoria visível" description="Se desligada, some do cardápio junto com os produtos." />
          </div>
        </div>
      </div>
      <div className="sticky bottom-0 flex items-center justify-end gap-2.5 border-t border-wine-700/10 bg-cream-50/95 px-5 py-4 backdrop-blur-sm sm:px-6">
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
          Cancelar
        </Button>
        <Button type="submit" loading={saving}>
          {category ? "Salvar alterações" : "Criar categoria"}
        </Button>
      </div>
    </form>
  );
}

export function CategoryFormModal({
  open,
  category,
  onClose,
  onSaved,
}: {
  open: boolean;
  category: CategoryDto | null;
  onClose: () => void;
  onSaved: (category: CategoryDto) => void;
}) {
  return (
    <Modal
      open={open}
      onOpenChange={(value) => (value ? undefined : onClose())}
      size="md"
      title={category ? "Editar categoria" : "Nova categoria"}
      description={category ? `Alterando “${category.name}”.` : "Organize o cardápio em seções para facilitar a escolha dos clientes."}
    >
      {open ? <CategoryForm key={category?.id ?? "new"} category={category} onClose={onClose} onSaved={onSaved} /> : null}
    </Modal>
  );
}
