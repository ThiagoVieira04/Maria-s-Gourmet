import type { HoursDay, StoreSettings, StoreState } from "../shared/types";
import { TIMEZONE } from "./config";

const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const WEEKDAY_TO_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const formatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TIMEZONE,
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function localWeekdayAndMinutes(now: Date): { weekday: number; minutes: number } {
  const parts = formatter.formatToParts(now);
  const weekdayName = parts.find((p) => p.type === "weekday")?.value ?? "Sun";
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return { weekday: WEEKDAY_TO_INDEX[weekdayName] ?? 0, minutes: hour * 60 + minute };
}

export function parseTimeToMinutes(value: string): number {
  const [hours, minutes] = value.split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return 0;
  return hours * 60 + minutes;
}

function getDay(hours: HoursDay[], day: number): HoursDay | undefined {
  return hours.find((h) => h.day === day);
}

function isWithinPeriod(entry: HoursDay, minutes: number): boolean {
  if (entry.closed) return false;
  const open = parseTimeToMinutes(entry.open);
  const close = parseTimeToMinutes(entry.close);
  if (close <= open) {
    // Funcionamento que atravessa a meia-noite (ex.: 18:00 às 01:00).
    return minutes >= open || minutes < close;
  }
  return minutes >= open && minutes < close;
}

/**
 * Calcula se a loja está aberta agora (horário de Brasília) e uma mensagem
 * amigável. `manualStatus` permite que o administrador force aberto/fechado.
 */
export function computeStoreState(settings: Pick<StoreSettings, "hours" | "manualStatus">, now: Date = new Date()): StoreState {
  if (settings.manualStatus === "open") {
    return { isOpen: true, message: "Estamos abertos e recebendo pedidos.", nextOpening: null };
  }
  if (settings.manualStatus === "closed") {
    return { isOpen: false, message: "Loja fechada temporariamente. Voltamos em breve!", nextOpening: null };
  }

  const { weekday, minutes } = localWeekdayAndMinutes(now);
  const today = getDay(settings.hours, weekday);

  if (today && isWithinPeriod(today, minutes)) {
    return { isOpen: true, message: `Aberto agora • pedidos até ${today.close}`, nextOpening: null };
  }

  // Se hoje ainda abre mais tarde (e o expediente não é de madrugada), o próximo horário é hoje.
  if (today && !today.closed) {
    const openToday = parseTimeToMinutes(today.open);
    const closeToday = parseTimeToMinutes(today.close);
    if (closeToday > openToday && minutes < openToday) {
      return {
        isOpen: false,
        message: `Fechado no momento • abre hoje às ${today.open}`,
        nextOpening: { day: weekday, time: today.open },
      };
    }
  }

  for (let offset = 1; offset <= 7; offset += 1) {
    const dayIndex = (weekday + offset) % 7;
    const entry = getDay(settings.hours, dayIndex);
    if (!entry || entry.closed) continue;
    const label = offset === 1 ? "amanhã" : WEEKDAYS[dayIndex];
    return {
      isOpen: false,
      message: `Fechado no momento • abre ${label} às ${entry.open}`,
      nextOpening: { day: dayIndex, time: entry.open },
    };
  }

  return { isOpen: false, message: "Fechado no momento.", nextOpening: null };
}
