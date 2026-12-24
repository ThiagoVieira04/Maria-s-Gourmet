import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "./seed";
import { computeStoreState } from "./store-state";

const hours = DEFAULT_SETTINGS.hours;
// Quinta-feira, 24/12/2026. Horário de Brasília = UTC-3.
const thursdayNoon = new Date("2026-12-24T15:00:00.000Z"); // 12:00 em Brasília
const thursdayMorning = new Date("2026-12-24T13:00:00.000Z"); // 10:00 em Brasília
const wednesdayNight = new Date("2026-12-24T02:00:00.000Z"); // 23:00 de quarta em Brasília
const mondayNoon = new Date("2026-12-28T15:00:00.000Z"); // 12:00 de segunda em Brasília

describe("horário de funcionamento", () => {
  it("abre dentro do horário de um dia com expediente", () => {
    const state = computeStoreState({ hours, manualStatus: "auto" }, thursdayNoon);
    expect(state.isOpen).toBe(true);
    expect(state.message).toContain("Aberto agora");
    expect(state.message).toContain("22:30");
  });

  it("fecha antes da abertura e informa que abre hoje", () => {
    const state = computeStoreState({ hours, manualStatus: "auto" }, thursdayMorning);
    expect(state.isOpen).toBe(false);
    expect(state.message).toContain("abre hoje às 11:00");
    expect(state.nextOpening).toEqual({ day: 4, time: "11:00" });
  });

  it("fecha depois do horário e informa a próxima abertura", () => {
    const state = computeStoreState({ hours, manualStatus: "auto" }, wednesdayNight);
    expect(state.isOpen).toBe(false);
    expect(state.message).toContain("abre amanhã às 11:00");
    expect(state.nextOpening).toEqual({ day: 4, time: "11:00" });
  });

  it("pula o dia de folga (segunda-feira)", () => {
    const state = computeStoreState({ hours, manualStatus: "auto" }, mondayNoon);
    expect(state.isOpen).toBe(false);
    expect(state.nextOpening).toEqual({ day: 2, time: "11:00" });
    expect(state.message).toContain("abre amanhã");
  });

  it("respeita o status manual aberto/fechado", () => {
    expect(computeStoreState({ hours, manualStatus: "open" }, wednesdayNight).isOpen).toBe(true);
    const forcedClosed = computeStoreState({ hours, manualStatus: "closed" }, thursdayNoon);
    expect(forcedClosed.isOpen).toBe(false);
    expect(forcedClosed.message).toContain("fechada temporariamente");
  });

  it("suporta horário que atravessa a meia-noite", () => {
    const overnight = hours.map((entry) => (entry.day === 3 ? { ...entry, open: "18:00", close: "01:00" } : entry));
    const atMidnight = new Date("2026-12-24T02:30:00.000Z"); // 23:30 de quarta
    const afterMidnight = new Date("2026-12-24T03:30:00.000Z"); // 00:30 de quinta
    expect(computeStoreState({ hours: overnight, manualStatus: "auto" }, atMidnight).isOpen).toBe(true);
    // 00:30 de quinta já é o expediente de quinta (11:00–22:30), então deve estar fechado.
    expect(computeStoreState({ hours: overnight, manualStatus: "auto" }, afterMidnight).isOpen).toBe(false);
  });
});
