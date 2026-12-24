import { describe, expect, it } from "vitest";
import { buildPixPayload, crc16, merchantCity, merchantName } from "./pix";

describe("PIX BR Code", () => {
  it("calcula o CRC16/CCITT-FALSE corretamente", () => {
    expect(crc16("123456789")).toBe("29B1");
  });

  it("normaliza nome do recebedor sem cortar palavras e com limite de 25 caracteres", () => {
    expect(merchantName("Shirley Souza de Aguiar Cordeiro")).toBe("SHIRLEY SOUZA DE AGUIAR");
    expect(merchantName("José da Silva").length).toBeLessThanOrEqual(25);
    expect(merchantCity("Magé")).toBe("MAGE");
  });

  it("monta o payload com chave, valor, txid e CRC válido", () => {
    const payload = buildPixPayload({
      key: "015.777.497-07",
      beneficiary: "Shirley Souza de Aguiar Cordeiro",
      city: "MAGE",
      amountCents: 2900,
      txid: "MG-0001",
    });

    expect(payload.startsWith("000201")).toBe(true);
    expect(payload).toContain("br.gov.bcb.pix");
    expect(payload).toContain("01577749707");
    expect(payload).toContain("540529.00");
    expect(payload).toContain("5303986");
    expect(payload).toContain("5802BR");
    expect(payload).toContain("SHIRLEY SOUZA DE AGUIAR");
    expect(payload).toContain("6004MAGE");
    expect(payload).toContain("0506MG0001");
    expect(payload.slice(-8, -4)).toBe("6304");

    const withoutCrc = payload.slice(0, -4);
    expect(payload.slice(-4)).toBe(crc16(withoutCrc));
  });

  it("gera payloads diferentes para valores diferentes", () => {
    const base = { key: "01577749707", beneficiary: "Shirley Souza de Aguiar Cordeiro", city: "MAGE", txid: "MG0002" };
    const a = buildPixPayload({ ...base, amountCents: 1200 });
    const b = buildPixPayload({ ...base, amountCents: 2200 });
    expect(a).not.toBe(b);
    expect(a).toContain("540512.00");
    expect(b).toContain("540522.00");
  });

  it("rejeita valor inválido e chave que não seja CPF", () => {
    expect(() =>
      buildPixPayload({ key: "01577749707", beneficiary: "Shirley", city: "MAGE", amountCents: 0, txid: "MG0001" }),
    ).toThrow();
    expect(() =>
      buildPixPayload({ key: "123", beneficiary: "Shirley", city: "MAGE", amountCents: 1200, txid: "MG0001" }),
    ).toThrow();
  });
});
