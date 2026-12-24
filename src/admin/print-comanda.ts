import type { OrderDto, PublicStoreSettings } from "../../shared/types";
import { formatBRL, formatDateTime, formatPhone, paymentMethodLabel, STATUS_META } from "../lib/format";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Abre uma janela com a comanda em formato de cupom (80mm) e dispara a impressão.
 * A janela é aberta de forma síncrona no clique para não ser bloqueada pelo navegador.
 */
export function printComanda(order: OrderDto, store: Pick<PublicStoreSettings, "store">): void {
  const win = window.open("", "_blank", "width=440,height=680");
  if (!win) return;

  const isDelivery = order.fulfillment === "delivery";
  const address = order.address;
  const addressHtml =
    isDelivery && address
      ? `${escapeHtml(address.street)}, ${escapeHtml(address.number)}${address.complement ? ` - ${escapeHtml(address.complement)}` : ""}<br/>${escapeHtml(address.neighborhoodName)} - ${escapeHtml(address.city)}/${escapeHtml(address.state)}<br/>CEP ${escapeHtml(address.cep)}${address.reference ? `<br/>Ref.: ${escapeHtml(address.reference)}` : ""}${order.zoneName ? `<br/>Região: ${escapeHtml(order.zoneName)}` : ""}`
      : "Retirada na loja";

  const itemsHtml = order.items
    .map((item) => {
      const options = item.options
        .map((option) => `&nbsp;&nbsp;+ ${escapeHtml(option.name)}${option.priceCents > 0 ? ` (${escapeHtml(formatBRL(option.priceCents))})` : " (grátis)"}`)
        .join("<br/>");
      return `<tr><td class="qty">${item.quantity}x</td><td><strong>${escapeHtml(item.name)}</strong>${options ? `<br/>${options}` : ""}${item.notes ? `<br/><em>Obs.: ${escapeHtml(item.notes)}</em>` : ""}</td><td class="right">${escapeHtml(formatBRL(item.lineTotalCents))}</td></tr>`;
    })
    .join("");

  const paymentLine = `${paymentMethodLabel(order.paymentMethod, order.cardType, order.fulfillment)} — ${order.paymentStatus === "paid" ? "PAGO" : order.paymentStatus === "review" ? "EM CONFERÊNCIA" : "A RECEBER"}`;
  const changeLine =
    order.paymentMethod === "cash" && order.changeForCents ? `<br/>Troco para ${escapeHtml(formatBRL(order.changeForCents))} (levar ${escapeHtml(formatBRL(order.changeForCents - order.totalCents))})` : "";

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<title>Comanda ${escapeHtml(order.code)} — ${escapeHtml(store.store.name)}</title>
<style>
  @page { size: 80mm auto; margin: 6mm; }
  * { box-sizing: border-box; }
  body { font-family: "Consolas", "Menlo", "Courier New", monospace; font-size: 12px; color: #111; margin: 0; padding: 8px; line-height: 1.45; width: 80mm; }
  h1 { font-size: 17px; text-align: center; margin: 0 0 2px; letter-spacing: 1px; }
  .center { text-align: center; }
  .muted { color: #444; font-size: 11px; }
  .code { text-align: center; font-size: 22px; font-weight: bold; margin: 6px 0 2px; letter-spacing: 1px; }
  .status { text-align: center; font-size: 13px; font-weight: bold; margin-bottom: 6px; text-transform: uppercase; }
  hr { border: 0; border-top: 1px dashed #333; margin: 8px 0; }
  table { width: 100%; border-collapse: collapse; }
  td { vertical-align: top; padding: 3px 0; }
  td.qty { width: 28px; font-weight: bold; white-space: nowrap; }
  td.right, th.right { text-align: right; white-space: nowrap; }
  .row { display: flex; justify-content: space-between; gap: 8px; }
  .total { font-size: 16px; font-weight: bold; margin-top: 4px; }
  .block { margin: 2px 0; }
  .label { font-weight: bold; text-transform: uppercase; font-size: 10px; letter-spacing: .5px; }
  .note { border: 1px solid #111; padding: 4px 6px; margin-top: 4px; }
  .footer { text-align: center; font-size: 10px; margin-top: 8px; color: #333; }
  @media print { body { width: auto; padding: 0; } .no-print { display: none !important; } }
</style>
</head>
<body>
  <h1>${escapeHtml(store.store.name.toUpperCase())}</h1>
  <div class="center muted">${escapeHtml(store.store.addressLine)}</div>
  <div class="center muted">Comanda de produção • ${escapeHtml(formatDateTime(new Date()))}</div>
  <hr />
  <div class="code">${escapeHtml(order.code)}</div>
  <div class="status">${escapeHtml(STATUS_META[order.status].label)}</div>
  <div class="center"><strong>${isDelivery ? "ENTREGA" : "RETIRADA"}</strong> • Pedido feito em ${escapeHtml(formatDateTime(order.createdAt))}</div>
  <hr />
  <div class="block"><span class="label">Cliente</span><br/>${escapeHtml(order.customerName)}<br/>${escapeHtml(formatPhone(order.customerPhone))}</div>
  <div class="block"><span class="label">${isDelivery ? "Endereço de entrega" : "Retirada"}</span><br/>${addressHtml}</div>
  <hr />
  <table>
    <thead><tr><th class="left">Qtd</th><th class="left">Item</th><th class="right">Valor</th></tr></thead>
    <tbody>${itemsHtml}</tbody>
  </table>
  <hr />
  <div class="row"><span>Subtotal</span><span>${escapeHtml(formatBRL(order.subtotalCents))}</span></div>
  <div class="row"><span>Taxa de entrega</span><span>${isDelivery ? (order.deliveryFeeCents === 0 ? "Grátis" : escapeHtml(formatBRL(order.deliveryFeeCents))) : "Retirada"}</span></div>
  <div class="row total"><span>TOTAL</span><span>${escapeHtml(formatBRL(order.totalCents))}</span></div>
  <hr />
  <div class="block"><span class="label">Pagamento</span><br/>${escapeHtml(paymentLine)}${changeLine}${order.pix && order.pix.txid ? `<br/>PIX txid: ${escapeHtml(order.pix.txid)}` : ""}</div>
  ${order.notes ? `<div class="note"><span class="label">Observação do pedido</span><br/>${escapeHtml(order.notes)}</div>` : ""}
  <hr />
  <div class="footer">Obrigado pela preferência!<br/>${escapeHtml(store.store.tagline)}</div>
  <div class="center no-print" style="margin-top:12px">
    <button onclick="window.print()" style="font:inherit;font-weight:bold;padding:8px 18px;cursor:pointer">Imprimir comanda</button>
  </div>
  <script>window.addEventListener("load", function () { setTimeout(function () { window.print(); }, 150); });</script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
}
