import { useQueryClient } from "@tanstack/react-query";
import {
  Banknote,
  Clock,
  CreditCard,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Landmark,
  LockKeyhole,
  MessageCircle,
  QrCode,
  Save,
  ShieldCheck,
  Store as StoreIcon,
} from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import type { HoursDay, ManualStatus, StoreSettings, StoreState } from "../../shared/types";
import { Button, Field, Input, Select, Textarea, Toggle } from "../components/ui";
import { ApiError, changeAdminPassword, changeAdminUsername, saveAdminSettings } from "../lib/api";
import { cn, formatCpf, formatPhone, onlyDigits, WEEKDAYS } from "../lib/format";
import { ADMIN_KEYS, useAdminContext, useAdminTitle } from "./admin-context";

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const MANUAL_STATUS_OPTIONS: Array<{ value: ManualStatus; label: string }> = [
  { value: "auto", label: "Automático — segue os horários abaixo" },
  { value: "open", label: "Forçar aberto — ignora os horários e aceita pedidos" },
  { value: "closed", label: "Forçar fechado — pausa os pedidos temporariamente" },
];

function formatWhatsappInput(value: string): string {
  const digits = onlyDigits(value).slice(0, 13);
  if (digits.length <= 11) return formatPhone(digits);
  return `+${digits.slice(0, 2)} (${digits.slice(2, 4)}) ${digits.slice(4, 9)}-${digits.slice(9, 13)}`;
}

function sortHours(hours: HoursDay[]): HoursDay[] {
  return WEEKDAYS.map(({ day }) => {
    const found = hours.find((entry) => entry.day === day);
    return found ?? { day, closed: true, open: "11:00", close: "22:00" };
  });
}

/** Salva as configurações e mantém o cache do painel e da loja em sincronia. */
function useSaveSettings() {
  const { bootstrap } = useAdminContext();
  const queryClient = useQueryClient();

  return async (next: StoreSettings) => {
    const result = await saveAdminSettings(next);
    queryClient.setQueryData(ADMIN_KEYS.bootstrap, { ...bootstrap, settings: result.settings, state: result.state });
    void queryClient.invalidateQueries({ queryKey: ["store"] });
    void queryClient.invalidateQueries({ queryKey: ADMIN_KEYS.summary });
    return result;
  };
}

function SectionCard({
  id,
  eyebrow,
  title,
  description,
  icon,
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="scroll-mt-36 rounded-3xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6 lg:scroll-mt-8"
    >
      <div className="flex items-start gap-3">
        <span className="hidden size-11 shrink-0 place-items-center rounded-2xl bg-primary-soft text-brand-fg sm:grid">{icon}</span>
        <div className="min-w-0">
          <p className="text-xs font-bold tracking-[0.2em] text-accent uppercase">{eyebrow}</p>
          <h2 id={`${id}-title`} className="mt-0.5 font-display text-2xl leading-tight font-semibold text-heading">
            {title}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-fg-soft">{description}</p>
        </div>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

/* ------------------------------ Dados da loja ----------------------------- */

function StoreInfoForm({ settings }: { settings: StoreSettings }) {
  const saveSettings = useSaveSettings();
  const store = settings.store;
  const [name, setName] = useState(store.name);
  const [tagline, setTagline] = useState(store.tagline);
  const [description, setDescription] = useState(store.description);
  const [whatsapp, setWhatsapp] = useState(store.whatsapp ? formatWhatsappInput(store.whatsapp) : "");
  const [addressLine, setAddressLine] = useState(store.addressLine);
  const [city, setCity] = useState(store.city);
  const [stateUf, setStateUf] = useState(store.state);
  const [instagram, setInstagram] = useState(store.instagram);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const cleanName = name.trim();
    const cleanTagline = tagline.trim();
    const cleanDescription = description.trim();
    const cleanAddress = addressLine.trim();
    const cleanCity = city.trim();
    const cleanUf = stateUf.trim().toUpperCase();
    const cleanInstagram = instagram.trim();
    const whatsappDigits = onlyDigits(whatsapp);

    if (cleanName.length < 2) return toast.error("Informe o nome da loja.");
    if (cleanTagline.length < 2) return toast.error("Informe a frase de destaque da loja.");
    if (cleanDescription.length < 2) return toast.error("Informe a descrição da loja.");
    if (cleanAddress.length < 2) return toast.error("Informe o endereço/cidade exibido na loja.");
    if (cleanCity.length < 2) return toast.error("Informe a cidade.");
    if (cleanUf.length !== 2) return toast.error("Use a sigla do estado com 2 letras (ex.: RJ).");
    if (whatsappDigits.length > 0 && (whatsappDigits.length < 10 || whatsappDigits.length > 13)) {
      return toast.error("WhatsApp inválido. Use DDD + número (ex.: (21) 99999-9999).");
    }
    if (cleanInstagram && !/^@?[A-Za-z0-9._]+$/.test(cleanInstagram)) {
      return toast.error("Instagram inválido. Use apenas letras, números, pontos e sublinhado (ex.: @mariasgourmet).");
    }

    setSaving(true);
    try {
      await saveSettings({
        ...settings,
        store: {
          name: cleanName,
          tagline: cleanTagline,
          description: cleanDescription,
          whatsapp: whatsappDigits,
          addressLine: cleanAddress,
          city: cleanCity,
          state: cleanUf,
          instagram: cleanInstagram,
        },
      });
      toast.success("Dados da loja atualizados!");
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível salvar os dados da loja. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome da loja" htmlFor="store-name" required>
          <Input id="store-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} placeholder="Maria's Gourmet" />
        </Field>
        <Field label="Instagram" htmlFor="store-instagram" hint="Opcional. Ex.: @mariasgourmet. Aparece no rodapé do site.">
          <Input
            id="store-instagram"
            value={instagram}
            onChange={(event) => setInstagram(event.target.value.replace(/[^@A-Za-z0-9._]/g, ""))}
            maxLength={80}
            placeholder="@mariasgourmet"
          />
        </Field>
        <Field label="Frase de destaque (slogan)" htmlFor="store-tagline" required className="sm:col-span-2" hint="Aparece na página inicial, no rodapé e na comanda.">
          <Input id="store-tagline" value={tagline} onChange={(event) => setTagline(event.target.value)} maxLength={180} />
        </Field>
        <Field
          label="Descrição da loja"
          htmlFor="store-description"
          required
          className="sm:col-span-2"
          hint="Usada na página inicial, na sacola e em compartilhamentos. Fale do sabor, do preço e do carinho na preparação."
        >
          <Textarea id="store-description" rows={3} value={description} onChange={(event) => setDescription(event.target.value)} maxLength={500} />
        </Field>
        <Field
          label="WhatsApp da loja"
          htmlFor="store-whatsapp"
          hint="Opcional, mas recomendado. Com DDD (ex.: (21) 99999-9999). É o número que os clientes usam para tirar dúvidas e que aparece nos pedidos."
        >
          <div className="relative">
            <MessageCircle className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-fg-soft/60" aria-hidden />
            <Input
              id="store-whatsapp"
              type="tel"
              inputMode="tel"
              value={whatsapp}
              onChange={(event) => setWhatsapp(formatWhatsappInput(event.target.value))}
              placeholder="(21) 99999-9999"
              className="pl-10"
            />
          </div>
        </Field>
        <Field
          label="Endereço/cidade exibido no site"
          htmlFor="store-address"
          required
          hint="Ex.: “Piabetá, Magé — RJ”. Aparece no topo do site, no rodapé e na comanda."
        >
          <Input id="store-address" value={addressLine} onChange={(event) => setAddressLine(event.target.value)} maxLength={160} placeholder="Piabetá, Magé — RJ" />
        </Field>
        <Field label="Cidade" htmlFor="store-city" required hint="Cidade usada em endereços e na loja.">
          <Input id="store-city" value={city} onChange={(event) => setCity(event.target.value)} maxLength={80} placeholder="Magé" />
        </Field>
        <Field label="UF" htmlFor="store-uf" required hint="Sigla do estado com 2 letras.">
          <Input
            id="store-uf"
            value={stateUf}
            onChange={(event) => setStateUf(event.target.value.replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 2))}
            maxLength={2}
            placeholder="RJ"
            className="uppercase"
          />
        </Field>
      </div>

      <div className="mt-5 flex justify-end">
        <Button type="submit" loading={saving}>
          <Save className="size-4" /> Salvar dados da loja
        </Button>
      </div>
    </form>
  );
}

/* ------------------------------- Horários -------------------------------- */

function HoursForm({ settings, state }: { settings: StoreSettings; state: StoreState }) {
  const saveSettings = useSaveSettings();
  const [manualStatus, setManualStatus] = useState<ManualStatus>(settings.manualStatus);
  const [hours, setHours] = useState<HoursDay[]>(() => sortHours(settings.hours));
  const [saving, setSaving] = useState(false);

  function updateDay(day: number, patch: Partial<HoursDay>) {
    setHours((current) => current.map((entry) => (entry.day === day ? { ...entry, ...patch } : entry)));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    for (const entry of hours) {
      const label = WEEKDAYS.find((item) => item.day === entry.day)?.label ?? `Dia ${entry.day}`;
      if (!TIME_PATTERN.test(entry.open) || !TIME_PATTERN.test(entry.close)) {
        return toast.error(`${label}: informe horários válidos de abertura e fechamento.`);
      }
      if (!entry.closed && entry.open === entry.close) {
        return toast.error(`${label}: abertura e fechamento não podem ser iguais.`);
      }
    }

    setSaving(true);
    try {
      await saveSettings({ ...settings, hours: sortHours(hours), manualStatus });
      toast.success("Horários e status da loja atualizados!");
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível salvar os horários. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div
        className={cn(
          "mb-5 flex items-start gap-3 rounded-2xl border px-4 py-3.5",
          state.isOpen ? "border-success-line bg-success-soft/70" : "border-danger-line bg-danger-soft",
        )}
      >
        <span
          className={cn(
            "mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl",
            state.isOpen ? "bg-leaf-500 text-white" : "bg-danger-soft text-danger",
          )}
        >
          <Clock className="size-4" />
        </span>
        <div className="min-w-0 text-sm">
          <p className={cn("font-bold", state.isOpen ? "text-success" : "text-danger")}>
            {state.isOpen ? "A loja está aberta agora" : "A loja está fechada agora"}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-fg-soft">{state.message}</p>
        </div>
      </div>

      <Field
        label="Status manual"
        htmlFor="store-manual-status"
        hint="Use “Automático” no dia a dia. “Forçar aberto” ou “Forçar fechado” tem prioridade sobre os horários (útil para feriados ou imprevistos)."
      >
        <Select id="store-manual-status" value={manualStatus} onChange={(event) => setManualStatus(event.target.value as ManualStatus)}>
          {MANUAL_STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </Field>

      <div className="mt-5">
        <p className="text-sm font-bold text-heading">Horário de funcionamento por dia da semana</p>
        <p className="mt-0.5 text-xs leading-relaxed text-fg-soft">
          Horários no fuso de Brasília. Se o fechamento for antes da abertura, o expediente atravessa a meia-noite (ex.: 18:00 às 01:00).
        </p>
        <div className="mt-3 space-y-2">
          {hours.map((entry) => {
            const day = WEEKDAYS.find((item) => item.day === entry.day);
            const closed = entry.closed;
            return (
              <div
                key={entry.day}
                className={cn(
                  "grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 rounded-2xl border border-line px-3.5 py-3 sm:grid-cols-[minmax(120px,1fr)_auto_auto_auto]",
                  closed ? "bg-surface-2/70" : "bg-page",
                )}
              >
                <p className={cn("text-sm font-bold", closed ? "text-fg-soft" : "text-heading")}>{day?.label}</p>
                <label className="flex min-h-11 cursor-pointer items-center justify-end gap-2 text-xs font-semibold text-fg-soft sm:justify-self-start">
                  <input
                    type="checkbox"
                    checked={closed}
                    onChange={(event) => updateDay(entry.day, { closed: event.target.checked })}
                    className="size-4 cursor-pointer accent-[var(--color-wine-700)]"
                  />
                  Fechado
                </label>
                <div className="col-span-2 flex items-center gap-2 sm:col-span-1">
                  <label className="sr-only" htmlFor={`hours-open-${entry.day}`}>
                    Abertura de {day?.label}
                  </label>
                  <Input
                    id={`hours-open-${entry.day}`}
                    type="time"
                    value={entry.open}
                    disabled={closed}
                    onChange={(event) => updateDay(entry.day, { open: event.target.value })}
                    className="w-full sm:w-32"
                  />
                  <span className="text-xs font-semibold text-fg-soft">às</span>
                  <label className="sr-only" htmlFor={`hours-close-${entry.day}`}>
                    Fechamento de {day?.label}
                  </label>
                  <Input
                    id={`hours-close-${entry.day}`}
                    type="time"
                    value={entry.close}
                    disabled={closed}
                    onChange={(event) => updateDay(entry.day, { close: event.target.value })}
                    className="w-full sm:w-32"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-5 flex justify-end">
        <Button type="submit" loading={saving}>
          <Save className="size-4" /> Salvar horários e status
        </Button>
      </div>
    </form>
  );
}

/* ------------------------------- Pagamentos ------------------------------ */

function PaymentsForm({ settings }: { settings: StoreSettings }) {
  const saveSettings = useSaveSettings();
  const payments = settings.payments;
  const [pixEnabled, setPixEnabled] = useState(payments.pixEnabled);
  const [cashEnabled, setCashEnabled] = useState(payments.cashEnabled);
  const [cardEnabled, setCardEnabled] = useState(payments.cardEnabled);
  const [pixKey, setPixKey] = useState(formatCpf(payments.pix.key));
  const [beneficiary, setBeneficiary] = useState(payments.pix.beneficiary);
  const [pixCity, setPixCity] = useState(payments.pix.city);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!pixEnabled && !cashEnabled && !cardEnabled) {
      return toast.error("Ative pelo menos uma forma de pagamento.");
    }
    const keyDigits = onlyDigits(pixKey);
    const cleanBeneficiary = beneficiary.trim();
    const cleanCity = pixCity.trim();
    if (pixEnabled && keyDigits.length !== 11) {
      return toast.error("A chave PIX deve ser um CPF com 11 dígitos.");
    }
    if (pixEnabled && cleanBeneficiary.length < 2) {
      return toast.error("Informe o nome do recebedor que aparece no app do banco.");
    }
    if (pixEnabled && cleanCity.length < 2) {
      return toast.error("Informe a cidade da conta PIX (ex.: MAGE).");
    }

    setSaving(true);
    try {
      await saveSettings({
        ...settings,
        payments: {
          pixEnabled,
          cashEnabled,
          cardEnabled,
          pix: {
            keyType: "cpf",
            key: keyDigits || payments.pix.key,
            beneficiary: cleanBeneficiary || payments.pix.beneficiary,
            city: (cleanCity || payments.pix.city).toUpperCase(),
          },
        },
      });
      toast.success("Formas de pagamento atualizadas!");
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível salvar os pagamentos. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-line bg-page p-4">
          <Toggle
            checked={pixEnabled}
            onChange={setPixEnabled}
            label="PIX"
            description="Cliente paga antes; a loja confere e confirma manualmente."
          />
        </div>
        <div className="rounded-2xl border border-line bg-page p-4">
          <Toggle
            checked={cashEnabled}
            onChange={setCashEnabled}
            label="Dinheiro"
            description="Pago na entrega ou na retirada. O cliente pode informar troco."
          />
        </div>
        <div className="rounded-2xl border border-line bg-page p-4">
          <Toggle
            checked={cardEnabled}
            onChange={setCardEnabled}
            label="Cartão na entrega/retirada"
            description="Débito ou crédito na maquininha. Não há cobrança online."
          />
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <div className="flex items-start gap-2.5 rounded-2xl bg-surface-2 px-3.5 py-3 text-xs leading-relaxed text-fg-soft">
          <QrCode className="mt-0.5 size-4 shrink-0 text-brand-fg" />
          <span>
            <strong className="text-fg">PIX:</strong> o site gera um QR Code com valor exato e código MG do pedido. O cliente toca em “Já fiz o
            pagamento” e a loja confirma pelo app do banco.
          </span>
        </div>
        <div className="flex items-start gap-2.5 rounded-2xl bg-surface-2 px-3.5 py-3 text-xs leading-relaxed text-fg-soft">
          <Banknote className="mt-0.5 size-4 shrink-0 text-brand-fg" />
          <span>
            <strong className="text-fg">Dinheiro:</strong> o pedido já entra na fila e o pagamento fica “a receber” até a entrega/retirada (ou
            confirmação manual).
          </span>
        </div>
        <div className="flex items-start gap-2.5 rounded-2xl bg-surface-2 px-3.5 py-3 text-xs leading-relaxed text-fg-soft">
          <CreditCard className="mt-0.5 size-4 shrink-0 text-brand-fg" />
          <span>
            <strong className="text-fg">Cartão:</strong> apenas débito ou crédito na maquininha, no momento da entrega ou retirada. Nenhum dado
            de cartão passa pelo site.
          </span>
        </div>
      </div>

      <div className={cn("mt-5 rounded-2xl border border-line p-4", pixEnabled ? "bg-page" : "bg-surface-2 opacity-70")}>
        <div className="flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-xl bg-primary-soft text-brand-fg">
            <Landmark className="size-4" />
          </span>
          <div>
            <p className="text-sm font-bold text-heading">Conta recebedora do PIX</p>
            <p className="text-xs text-fg-soft">Esses dados aparecem para o cliente na tela de pagamento e na conferência do painel.</p>
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Chave PIX (CPF)" htmlFor="pix-key" hint="Somente números e pontos; o CPF precisa ter 11 dígitos.">
            <Input
              id="pix-key"
              inputMode="numeric"
              value={pixKey}
              onChange={(event) => setPixKey(formatCpf(event.target.value))}
              placeholder="000.000.000-00"
              disabled={!pixEnabled}
            />
          </Field>
          <Field label="Cidade da conta PIX" htmlFor="pix-city" hint="Fica gravada no código PIX (BR Code), em letras maiúsculas. Ex.: MAGE.">
            <Input
              id="pix-city"
              value={pixCity}
              onChange={(event) => setPixCity(event.target.value.toUpperCase())}
              maxLength={40}
              placeholder="MAGE"
              className="uppercase"
              disabled={!pixEnabled}
            />
          </Field>
          <Field label="Nome do recebedor" htmlFor="pix-beneficiary" className="sm:col-span-2" hint="Exatamente como está na conta do Mercado Pago.">
            <Input
              id="pix-beneficiary"
              value={beneficiary}
              onChange={(event) => setBeneficiary(event.target.value)}
              maxLength={80}
              placeholder="Nome completo do titular"
              disabled={!pixEnabled}
            />
          </Field>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-gold-400/50 bg-accent-soft/60 px-3.5 py-3 text-xs leading-relaxed text-accent-strong">
          <Info className="mt-0.5 size-4 shrink-0" />
          <p>
            <strong className="font-bold">A confirmação do PIX é sempre manual.</strong> O site não consulta o banco nem confirma pagamentos
            sozinho. Sempre confira o valor recebido no app do Mercado Pago antes de clicar em <strong>Confirmar pagamento PIX</strong> no
            pedido. Se trocar a chave, teste um pedido de valor baixo antes de divulgar o link.
          </p>
        </div>
      </div>

      <div className="mt-5 flex justify-end">
        <Button type="submit" loading={saving}>
          <Save className="size-4" /> Salvar pagamentos
        </Button>
      </div>
    </form>
  );
}

/* ------------------------------ Dados de exemplo -------------------------- */

function DemoDataForm({ settings }: { settings: StoreSettings }) {
  const saveSettings = useSaveSettings();
  const [demoData, setDemoData] = useState(settings.demoData);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await saveSettings({ ...settings, demoData });
      toast.success(demoData ? "Aviso de dados de exemplo mantido." : "Aviso de dados de exemplo desativado.");
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível salvar essa preferência.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="rounded-2xl border border-line bg-page p-4">
        <Toggle
          checked={demoData}
          onChange={setDemoData}
          label="Exibir aviso de dados de exemplo no painel"
          description="Cardápio, preços, bairros, horários e textos vieram de uma amostra inicial. Mantenha o aviso ligado até conferir todos os dados reais da loja e desligue-o depois."
        />
      </div>
      <div className="mt-4 flex justify-end">
        <Button type="submit" variant="outline" loading={saving}>
          <Save className="size-4" /> Salvar preferência
        </Button>
      </div>
    </form>
  );
}

/* -------------------------------- Usuário -------------------------------- */

function UsernameForm() {
  const { bootstrap } = useAdminContext();
  const queryClient = useQueryClient();
  const { admin } = bootstrap;
  const [newUsername, setNewUsername] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const username = newUsername.trim();
    if (username.length < 2) return toast.error("Informe um usuário com pelo menos 2 caracteres.");
    if (!/^[A-Za-z0-9._@+-]+$/.test(username)) {
      return toast.error("Use apenas letras, números, ponto, hífen, sublinhado, + ou @ no usuário.");
    }
    if (username.toLowerCase() === admin.email.toLowerCase()) {
      return toast.error("O novo usuário precisa ser diferente do atual.");
    }
    if (!currentPassword) return toast.error("Informe sua senha atual.");

    setSaving(true);
    try {
      const result = await changeAdminUsername(currentPassword, username);
      queryClient.setQueryData(ADMIN_KEYS.bootstrap, { ...bootstrap, admin: result.admin });
      setNewUsername("");
      setCurrentPassword("");
      toast.success("Usuário alterado com sucesso!", {
        description: "Use o novo usuário para entrar no painel.",
      });
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível alterar o usuário. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <p className="mb-4 text-sm text-fg-soft">
        Usuário atual: <strong className="font-bold text-heading">{admin.email}</strong>
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Novo usuário" htmlFor="username-new" required hint="Pode ser um usuário simples (ex.: marias) ou um e-mail.">
          <Input
            id="username-new"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={newUsername}
            onChange={(event) => setNewUsername(event.target.value)}
            placeholder="Novo usuário"
          />
        </Field>
        <Field label="Senha atual" htmlFor="username-current-password" required>
          <Input
            id="username-current-password"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            placeholder="Confirme com sua senha atual"
          />
        </Field>
      </div>

      <div className="mt-3 flex justify-end">
        <Button type="submit" loading={saving}>
          <Save className="size-4" /> Alterar usuário
        </Button>
      </div>
    </form>
  );
}

/* --------------------------------- Senha --------------------------------- */

function PasswordForm() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!currentPassword) return toast.error("Informe sua senha atual.");
    if (newPassword.length < 8) return toast.error("A nova senha precisa ter pelo menos 8 caracteres.");
    if (newPassword !== confirmPassword) return toast.error("A confirmação não confere com a nova senha.");
    if (newPassword === currentPassword) return toast.error("A nova senha precisa ser diferente da senha atual.");

    setSaving(true);
    try {
      await changeAdminPassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Senha alterada com sucesso!", {
        description: "Por segurança, os outros dispositivos conectados ao painel foram desconectados.",
      });
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível alterar a senha. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  const inputType = showPasswords ? "text" : "password";

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Senha atual" htmlFor="password-current" required className="sm:col-span-2">
          <Input
            id="password-current"
            type={inputType}
            autoComplete="current-password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            placeholder="Digite sua senha atual"
          />
        </Field>
        <Field label="Nova senha" htmlFor="password-new" required hint="Mínimo de 8 caracteres.">
          <Input
            id="password-new"
            type={inputType}
            autoComplete="new-password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            placeholder="Nova senha"
          />
        </Field>
        <Field label="Confirmar nova senha" htmlFor="password-confirm" required>
          <Input
            id="password-confirm"
            type={inputType}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            placeholder="Repita a nova senha"
          />
        </Field>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-xs font-semibold text-fg-soft">
          <input
            type="checkbox"
            checked={showPasswords}
            onChange={(event) => setShowPasswords(event.target.checked)}
            className="size-4 cursor-pointer accent-[var(--color-wine-700)]"
          />
          {showPasswords ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
          Mostrar senhas
        </label>
        <Button type="submit" loading={saving}>
          <KeyRound className="size-4" /> Alterar senha
        </Button>
      </div>
    </form>
  );
}

/* --------------------------------- Página -------------------------------- */

const QUICK_LINKS = [
  { href: "#config-loja", label: "Dados da loja", icon: StoreIcon },
  { href: "#config-horarios", label: "Horários", icon: Clock },
  { href: "#config-pagamentos", label: "Pagamentos e PIX", icon: QrCode },
  { href: "#config-demo", label: "Dados de exemplo", icon: Info },
  { href: "#config-seguranca", label: "Senha de acesso", icon: LockKeyhole },
] as const;

export function AdminSettingsPage() {
  useAdminTitle("Configurações");
  const { bootstrap } = useAdminContext();
  const { settings, state, admin } = bootstrap;

  return (
    <div>
      <div>
        <p className="text-xs font-bold tracking-[0.2em] text-accent uppercase">Administração</p>
        <h1 className="mt-0.5 font-display text-3xl font-semibold text-heading">Configurações</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-fg-soft">
          Ajuste os dados da loja, os horários de atendimento, as formas de pagamento e o acesso ao painel. Cada seção é salva separadamente.
        </p>
      </div>

      {/* Atalhos internos */}
      <nav aria-label="Seções das configurações" className="no-scrollbar -mx-1 mt-5 flex gap-2 overflow-x-auto px-1 py-0.5">
        {QUICK_LINKS.map((link) => (
          <a
            key={link.href}
            href={link.href}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 py-2 text-xs font-bold whitespace-nowrap text-brand-fg transition-colors hover:border-gold-500 hover:bg-accent-soft/60"
          >
            <link.icon className="size-3.5" /> {link.label}
          </a>
        ))}
      </nav>

      <div className="mt-5 space-y-6">
        <SectionCard
          id="config-loja"
          eyebrow="Identidade"
          title="Dados da loja"
          description="Nome, slogan, descrição, contato e localização exibidos no site e na comanda."
          icon={<StoreIcon className="size-5" />}
        >
          <StoreInfoForm key={JSON.stringify(settings.store)} settings={settings} />
        </SectionCard>

        <SectionCard
          id="config-horarios"
          eyebrow="Funcionamento"
          title="Horários e status da loja"
          description="Defina quando a loja aceita pedidos ou pause o atendimento manualmente quando precisar."
          icon={<Clock className="size-5" />}
        >
          <HoursForm
            key={`${JSON.stringify(settings.hours)}-${settings.manualStatus}`}
            settings={settings}
            state={state}
          />
        </SectionCard>

        <SectionCard
          id="config-pagamentos"
          eyebrow="Checkout"
          title="Formas de pagamento e PIX"
          description="Escolha o que o cliente pode usar para pagar e confira os dados da conta que recebe os PIX."
          icon={<ShieldCheck className="size-5" />}
        >
          <PaymentsForm key={JSON.stringify(settings.payments)} settings={settings} />
        </SectionCard>

        <SectionCard
          id="config-demo"
          eyebrow="Implantação"
          title="Dados de exemplo"
          description="Controle o lembrete de que o cardápio e as configurações iniciais ainda são uma amostra."
          icon={<Info className="size-5" />}
        >
          <DemoDataForm key={String(settings.demoData)} settings={settings} />
        </SectionCard>

        <SectionCard
          id="config-seguranca"
          eyebrow="Segurança"
          title="Usuário e senha de acesso ao painel"
          description={`Você está conectado como ${admin.name} (usuário: ${admin.email}). Altere o usuário ou a senha sempre que precisar.`}
          icon={<LockKeyhole className="size-5" />}
        >
          <UsernameForm />
          <div className="my-6 border-t border-line" />
          <PasswordForm />
        </SectionCard>
      </div>
    </div>
  );
}
