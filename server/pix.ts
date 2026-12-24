/**
 * Gerador de BR Code PIX estático (EMV MPM) com valor e txid.
 * A chave PIX é pública por natureza; a confirmação do pagamento é manual
 * nesta versão (o administrador confere no app do banco e baixa no painel).
 */

export function onlyDigits(value: string): string {
  return value.replace(/\D+/g, "");
}

export function toAsciiUpper(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

function emv(id: string, value: string): string {
  const length = value.length;
  if (length > 99) throw new Error(`Campo EMV ${id} excede 99 caracteres.`);
  return `${id}${String(length).padStart(2, "0")}${value}`;
}

/** CRC16/CCITT-FALSE, conforme especificação do BR Code. */
export function crc16(payload: string): string {
  let crc = 0xffff;
  const bytes = new TextEncoder().encode(payload);
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** Nome do recebedor no BR Code: até 25 caracteres, sem cortar palavra no meio. */
export function merchantName(name: string): string {
  const normalized = toAsciiUpper(name);
  const words = normalized.split(" ").filter(Boolean);
  let result = "";
  for (const word of words) {
    const candidate = result ? `${result} ${word}` : word;
    if (candidate.length > 25) break;
    result = candidate;
  }
  if (!result) result = normalized.replace(/\s+/g, "").slice(0, 25);
  return result || "RECEBEDOR";
}

export function merchantCity(city: string): string {
  return toAsciiUpper(city).slice(0, 15) || "BRASIL";
}

export function sanitizeTxid(txid: string): string {
  const cleaned = txid.replace(/[^A-Za-z0-9]/g, "").slice(0, 25);
  return cleaned || "***";
}

export interface PixPayloadInput {
  key: string;
  beneficiary: string;
  city: string;
  amountCents: number;
  txid: string;
}

export function buildPixPayload(input: PixPayloadInput): string {
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    throw new Error("Valor do PIX inválido.");
  }
  const key = onlyDigits(input.key);
  if (key.length !== 11) throw new Error("A chave PIX deve ser um CPF com 11 dígitos.");

  const merchantAccount = emv("26", emv("00", "br.gov.bcb.pix") + emv("01", key));
  const amount = (input.amountCents / 100).toFixed(2);

  const payloadWithoutCrc =
    emv("00", "01") +
    merchantAccount +
    emv("52", "0000") +
    emv("53", "986") +
    emv("54", amount) +
    emv("58", "BR") +
    emv("59", merchantName(input.beneficiary)) +
    emv("60", merchantCity(input.city)) +
    emv("62", emv("05", sanitizeTxid(input.txid))) +
    "6304";

  return payloadWithoutCrc + crc16(payloadWithoutCrc);
}
