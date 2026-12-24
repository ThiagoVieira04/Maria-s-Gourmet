import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bike, Clock, MapPin, Pencil, Plus, Store, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import type { DeliverySettings, StoreSettings, ZoneDto } from "../../shared/types";
import { Button, Field, Input, Modal, Textarea, Toggle } from "../components/ui";
import { ApiError, createZone, deleteZone, saveAdminSettings, updateZone, type ZoneInput } from "../lib/api";
import { centsToInput, cn, formatBRL, parseCurrencyToCents } from "../lib/format";
import { ADMIN_KEYS, useAdminContext, useAdminRefresh, useAdminTitle } from "./admin-context";

function DeliverySettingsForm({ settings, onSaved }: { settings: StoreSettings; onSaved: (settings: StoreSettings) => void }) {
  const delivery = settings.delivery;
  const [enabled, setEnabled] = useState(delivery.enabled);
  const [pickupEnabled, setPickupEnabled] = useState(delivery.pickupEnabled);
  const [minOrder, setMinOrder] = useState(centsToInput(delivery.minOrderCents));
  const [pickupAddress, setPickupAddress] = useState(delivery.pickupAddress);
  const [pickupInstructions, setPickupInstructions] = useState(delivery.pickupInstructions);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!enabled && !pickupEnabled) {
      toast.error("Ative pelo menos uma opção: entrega ou retirada.");
      return;
    }
    if (pickupAddress.trim().length < 2) {
      toast.error("Informe o endereço de retirada.");
      return;
    }
    const nextDelivery: DeliverySettings = {
      enabled,
      pickupEnabled,
      minOrderCents: parseCurrencyToCents(minOrder),
      pickupAddress: pickupAddress.trim(),
      pickupInstructions: pickupInstructions.trim(),
    };
    setSaving(true);
    try {
      const result = await saveAdminSettings({ ...settings, delivery: nextDelivery });
      toast.success("Configurações de entrega salvas!");
      onSaved(result.settings);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível salvar as configurações.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="rounded-3xl border border-wine-700/8 bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
      <div className="flex items-center gap-2.5">
        <span className="grid size-10 place-items-center rounded-xl bg-wine-700/8 text-wine-700">
          <Bike className="size-5" />
        </span>
        <div>
          <h2 className="font-display text-xl font-semibold text-wine-900">Como os clientes recebem</h2>
          <p className="text-sm text-ink-soft">Ative, pause ou ajuste as regras de entrega e retirada.</p>
        </div>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-wine-700/10 bg-cream-50 p-4">
          <Toggle checked={enabled} onChange={setEnabled} label="Entrega ativa" description="Clientes podem escolher receber em casa com taxa por bairro." />
        </div>
        <div className="rounded-2xl border border-wine-700/10 bg-cream-50 p-4">
          <Toggle checked={pickupEnabled} onChange={setPickupEnabled} label="Retirada ativa" description="Clientes podem retirar o pedido no local, sem taxa." />
        </div>
        <Field label="Pedido mínimo para entrega (R$)" htmlFor="min-order" hint="Use 0,00 para não exigir valor mínimo.">
          <Input id="min-order" inputMode="decimal" value={minOrder} onChange={(event) => setMinOrder(event.target.value.replace(/[^\d.,]/g, ""))} placeholder="0,00" />
        </Field>
        <Field label="Endereço de retirada" htmlFor="pickup-address" hint="Aparece para o cliente que escolher retirada.">
          <Input id="pickup-address" value={pickupAddress} onChange={(event) => setPickupAddress(event.target.value)} maxLength={200} placeholder="Ex.: Rua Tânia, 130 — Piabetá, Magé/RJ" />
        </Field>
        <Field label="Instruções de retirada" htmlFor="pickup-instructions" hint="Ex.: horário de retirada, ponto de referência, quem procura." className="sm:col-span-2">
          <Textarea id="pickup-instructions" rows={2} maxLength={400} value={pickupInstructions} onChange={(event) => setPickupInstructions(event.target.value)} placeholder="Ex.: Retirar na portaria, informar o código do pedido." />
        </Field>
      </div>

      {parseCurrencyToCents(minOrder) > 0 ? (
        <p className="mt-3 text-xs text-ink-soft">
          Com o pedido mínimo de <strong className="font-bold text-wine-900">{formatBRL(parseCurrencyToCents(minOrder))}</strong>, pedidos de
          entrega abaixo desse valor são bloqueados. Na retirada não há mínimo.
        </p>
      ) : null}

      <div className="mt-5 flex justify-end">
        <Button type="submit" loading={saving}>
          Salvar configurações
        </Button>
      </div>
    </form>
  );
}

function ZoneForm({ zone, onClose, onSaved }: { zone: ZoneDto | null; onClose: () => void; onSaved: (zone: ZoneDto) => void }) {
  const [name, setName] = useState(zone?.name ?? "");
  const [fee, setFee] = useState(zone ? centsToInput(zone.feeCents) : "");
  const [etaMin, setEtaMin] = useState(String(zone?.etaMinMinutes ?? 40));
  const [etaMax, setEtaMax] = useState(String(zone?.etaMaxMinutes ?? 60));
  const [active, setActive] = useState(zone?.active ?? true);
  const [sortOrder, setSortOrder] = useState(String(zone?.sortOrder ?? 0));
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const feeCents = parseCurrencyToCents(fee);
    const etaMinMinutes = Math.floor(Number(etaMin) || 0);
    const etaMaxMinutes = Math.floor(Number(etaMax) || 0);
    if (name.trim().length < 2) {
      toast.error("Informe o nome do bairro/região.");
      return;
    }
    if (etaMinMinutes < 5 || etaMaxMinutes < 5) {
      toast.error("Informe tempos estimados de pelo menos 5 minutos.");
      return;
    }
    if (etaMaxMinutes < etaMinMinutes) {
      toast.error("O tempo máximo deve ser maior ou igual ao mínimo.");
      return;
    }
    const input: ZoneInput = {
      name: name.trim(),
      feeCents,
      etaMinMinutes,
      etaMaxMinutes,
      active,
      sortOrder: Math.max(0, Math.floor(Number(sortOrder) || 0)),
    };
    setSaving(true);
    try {
      const saved = zone ? await updateZone(zone.id, input) : await createZone(input);
      toast.success(zone ? "Bairro/região atualizado!" : "Bairro/região adicionado!");
      onSaved(saved);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível salvar o bairro/região.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="space-y-4 px-5 py-5 sm:px-6">
        <Field label="Nome do bairro ou região" htmlFor="zone-name" required hint="Aparece na lista de seleção do checkout.">
          <Input id="zone-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={70} placeholder="Ex.: Piabetá — Centro e proximidades" autoFocus />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Taxa de entrega (R$)" htmlFor="zone-fee" hint="0,00 = grátis">
            <Input id="zone-fee" inputMode="decimal" value={fee} onChange={(event) => setFee(event.target.value.replace(/[^\d.,]/g, ""))} placeholder="5,00" />
          </Field>
          <Field label="Tempo mínimo (min)" htmlFor="zone-eta-min">
            <Input id="zone-eta-min" type="number" min={5} max={240} value={etaMin} onChange={(event) => setEtaMin(event.target.value)} />
          </Field>
          <Field label="Tempo máximo (min)" htmlFor="zone-eta-max">
            <Input id="zone-eta-max" type="number" min={5} max={360} value={etaMax} onChange={(event) => setEtaMax(event.target.value)} />
          </Field>
        </div>
        <Field label="Ordem de exibição" htmlFor="zone-order" hint="Menor número aparece primeiro no checkout." className="sm:max-w-40">
          <Input id="zone-order" type="number" min={0} max={999} value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} />
        </Field>
        <div className="rounded-xl border border-wine-700/10 bg-white px-3.5 py-3">
          <Toggle checked={active} onChange={setActive} label="Bairro/região ativo" description="Se desligado, não aparece como opção de entrega." />
        </div>
      </div>
      <div className="sticky bottom-0 flex items-center justify-end gap-2.5 border-t border-wine-700/10 bg-cream-50/95 px-5 py-4 backdrop-blur-sm sm:px-6">
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
          Cancelar
        </Button>
        <Button type="submit" loading={saving}>
          {zone ? "Salvar alterações" : "Adicionar bairro/região"}
        </Button>
      </div>
    </form>
  );
}

export function AdminDeliveryPage() {
  useAdminTitle("Entrega");
  const { bootstrap } = useAdminContext();
  const refresh = useAdminRefresh();
  const queryClient = useQueryClient();
  const { zones, settings } = bootstrap;

  const [zoneModal, setZoneModal] = useState<{ open: boolean; zone: ZoneDto | null }>({ open: false, zone: null });
  const [deleteTarget, setDeleteTarget] = useState<ZoneDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const toggleMutation = useMutation({
    mutationFn: (zone: ZoneDto) =>
      updateZone(zone.id, {
        name: zone.name,
        feeCents: zone.feeCents,
        etaMinMinutes: zone.etaMinMinutes,
        etaMaxMinutes: zone.etaMaxMinutes,
        active: !zone.active,
        sortOrder: zone.sortOrder,
      }),
    onSuccess: (updated) => {
      toast.success(updated.active ? "Bairro/região ativado." : "Bairro/região desativado.");
      void refresh();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Não foi possível atualizar o bairro/região."),
  });

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteZone(deleteTarget.id);
      toast.success("Bairro/região excluído.");
      setDeleteTarget(null);
      await refresh();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível excluir o bairro/região.");
    } finally {
      setDeleting(false);
    }
  }

  const activeCount = zones.filter((zone) => zone.active).length;

  return (
    <div>
      <div>
        <p className="text-xs font-bold tracking-[0.2em] text-gold-600 uppercase">Logística</p>
        <h1 className="mt-0.5 font-display text-3xl font-semibold text-wine-900">Entrega e retirada</h1>
        <p className="mt-1 text-sm text-ink-soft">Defina os bairros atendidos, as taxas, o tempo estimado e as regras de retirada.</p>
      </div>

      <div className="mt-6 space-y-6">
        <DeliverySettingsForm
          key={JSON.stringify(settings.delivery)}
          settings={settings}
          onSaved={(saved) => {
            queryClient.setQueryData(ADMIN_KEYS.bootstrap, { ...bootstrap, settings: saved });
            void refresh();
          }}
        />

        <section className="rounded-3xl border border-wine-700/8 bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="grid size-10 place-items-center rounded-xl bg-gold-100 text-gold-700">
                <MapPin className="size-5" />
              </span>
              <div>
                <h2 className="font-display text-xl font-semibold text-wine-900">Bairros e taxas de entrega</h2>
                <p className="text-sm text-ink-soft">
                  {activeCount} {activeCount === 1 ? "região ativa" : "regiões ativas"} de {zones.length}. A taxa escolhida vale para os próximos pedidos.
                </p>
              </div>
            </div>
            <Button onClick={() => setZoneModal({ open: true, zone: null })}>
              <Plus className="size-4" /> Novo bairro/região
            </Button>
          </div>

          {zones.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-wine-700/20 px-5 py-10 text-center">
              <p className="font-display text-lg font-semibold text-wine-900">Nenhuma região cadastrada</p>
              <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-ink-soft">
                Sem bairros cadastrados, os clientes não conseguem escolher entrega. Adicione as regiões que você atende ou desative a entrega.
              </p>
            </div>
          ) : (
            <ul className="mt-5 space-y-2.5">
              {zones.map((zone) => (
                <li
                  key={zone.id}
                  className={cn(
                    "flex flex-col gap-3 rounded-2xl border border-wine-700/8 bg-cream-50 p-4 sm:flex-row sm:items-center sm:justify-between",
                    !zone.active && "opacity-70",
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-semibold text-wine-900">{zone.name}</h3>
                      {zone.active ? (
                        <span className="rounded-full bg-leaf-100 px-2 py-0.5 text-[10px] font-bold text-leaf-600">Ativo</span>
                      ) : (
                        <span className="rounded-full bg-ink/10 px-2 py-0.5 text-[10px] font-bold text-ink-soft">Inativo</span>
                      )}
                      <span className="text-[11px] text-ink-soft">ordem {zone.sortOrder}</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                      <span className="font-extrabold text-wine-900">{zone.feeCents === 0 ? "Entrega grátis" : formatBRL(zone.feeCents)}</span>
                      <span className="inline-flex items-center gap-1.5 text-ink-soft">
                        <Clock className="size-3.5" /> {zone.etaMinMinutes}–{zone.etaMaxMinutes} min
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={toggleMutation.isPending}
                      onClick={() => toggleMutation.mutate(zone)}
                      className={cn(
                        "h-9 cursor-pointer rounded-xl px-3 text-xs font-bold transition-colors disabled:cursor-wait disabled:opacity-60",
                        zone.active ? "bg-leaf-100 text-leaf-600 hover:bg-leaf-100/70" : "bg-cream-200 text-wine-700 hover:bg-cream-300",
                      )}
                    >
                      {zone.active ? "Desativar" : "Ativar"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoneModal({ open: true, zone })}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-wine-700/15 bg-white px-3 text-xs font-bold text-wine-700 transition-colors hover:bg-wine-700 hover:text-cream-50"
                    >
                      <Pencil className="size-3.5" /> Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(zone)}
                      aria-label={`Excluir ${zone.name}`}
                      className="grid size-9 cursor-pointer place-items-center rounded-xl border border-red-200 bg-white text-red-700 transition-colors hover:bg-red-600 hover:text-white"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <p className="mt-4 flex items-start gap-2 rounded-2xl bg-cream-100 px-4 py-3 text-xs leading-relaxed text-ink-soft">
            <Store className="mt-0.5 size-3.5 shrink-0" />
            Pedidos já realizados guardam a taxa e o endereço do momento em que foram feitos. Alterar ou excluir um bairro não muda pedidos
            antigos.
          </p>
        </section>
      </div>

      <Modal
        open={zoneModal.open}
        onOpenChange={(open) => (open ? undefined : setZoneModal({ open: false, zone: null }))}
        size="lg"
        title={zoneModal.zone ? "Editar bairro/região" : "Novo bairro/região"}
        description={zoneModal.zone ? `Alterando “${zoneModal.zone.name}”.` : "Cadastre uma região atendida com a taxa e o tempo estimado de entrega."}
      >
        {zoneModal.open ? (
          <ZoneForm
            key={zoneModal.zone?.id ?? "new"}
            zone={zoneModal.zone}
            onClose={() => setZoneModal({ open: false, zone: null })}
            onSaved={() => {
              setZoneModal({ open: false, zone: null });
              void refresh();
            }}
          />
        ) : null}
      </Modal>

      <Modal
        open={deleteTarget !== null}
        onOpenChange={(open) => (open ? undefined : setDeleteTarget(null))}
        size="sm"
        title="Excluir bairro/região?"
        description="Pedidos antigos preservam a taxa e o nome da região. Esta ação não pode ser desfeita."
        footer={
          <div className="flex justify-end gap-2.5">
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={() => void confirmDelete()} loading={deleting}>
              <Trash2 className="size-4" /> Excluir bairro/região
            </Button>
          </div>
        }
      >
        <div className="px-5 py-5 text-sm text-ink-soft">
          Você está prestes a excluir <strong className="font-bold text-wine-900">{deleteTarget?.name}</strong>.
        </div>
      </Modal>
    </div>
  );
}
