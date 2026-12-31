import { Camera, Clock, MapPin, MessageCircle } from "lucide-react";
import { Link } from "react-router-dom";
import type { PublicStoreSettings } from "../../shared/types";
import { WEEKDAYS, whatsappLink } from "../lib/format";
import { Logo } from "./Logo";

export function StoreFooter({ settings }: { settings: PublicStoreSettings }) {
  const hours = [...settings.hours].sort((a, b) => ((a.day + 6) % 7) - ((b.day + 6) % 7));
  const instagram = settings.store.instagram.replace(/^@/, "");

  return (
    <footer className="pattern-wine mt-20 text-cream-100">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:grid-cols-2 lg:grid-cols-4 lg:px-8">
        <div className="sm:col-span-2 lg:col-span-1">
          <div className="flex items-center gap-3">
            <Logo className="size-14 rounded-2xl sm:size-16" animated />
            <div>
              <p className="font-display text-xl font-semibold text-cream-50">{settings.store.name}</p>
              <p className="text-xs tracking-wide text-gold-300">Quentinhas caseiras</p>
            </div>
          </div>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-cream-200/80">{settings.store.tagline}</p>
        </div>

        <div>
          <h2 className="flex items-center gap-2 font-sans text-xs font-bold tracking-[0.18em] text-gold-300 uppercase">
            <Clock className="size-4" /> Horários
          </h2>
          <ul className="mt-4 space-y-1.5 text-sm text-cream-200/85">
            {hours.map((entry) => (
              <li key={entry.day} className="flex justify-between gap-4">
                <span>{WEEKDAYS.find((w) => w.day === entry.day)?.label}</span>
                <span className={entry.closed ? "text-cream-200/50" : "font-semibold text-cream-50"}>
                  {entry.closed ? "Fechado" : `${entry.open} – ${entry.close}`}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="flex items-center gap-2 font-sans text-xs font-bold tracking-[0.18em] text-gold-300 uppercase">
            <MapPin className="size-4" /> Onde estamos
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-cream-200/85">{settings.store.addressLine}</p>
          <p className="mt-2 text-sm leading-relaxed text-cream-200/70">
            Entregas em Piabetá e região. Consulte os bairros atendidos no checkout.
          </p>
          {settings.store.whatsapp ? (
            <a
              href={whatsappLink(settings.store.whatsapp, "Olá! Gostaria de tirar uma dúvida sobre o cardápio da Maria's Gourmet.")}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-leaf-500 px-4 text-sm font-bold text-white transition-colors hover:bg-leaf-600"
            >
              <MessageCircle className="size-4" /> Falar no WhatsApp
            </a>
          ) : null}
          {instagram ? (
            <a
              href={`https://instagram.com/${instagram}`}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm text-gold-300 hover:text-gold-100"
            >
              <Camera className="size-4" /> @{instagram}
            </a>
          ) : null}
        </div>

        <div>
          <h2 className="font-sans text-xs font-bold tracking-[0.18em] text-gold-300 uppercase">Acesso rápido</h2>
          <ul className="mt-2 text-sm text-cream-200/85">
            <li>
              <Link to="/" className="inline-flex min-h-11 min-w-11 items-center transition-colors hover:text-gold-300">
                Início
              </Link>
            </li>
            <li>
              <Link to="/cardapio" className="inline-flex min-h-11 items-center transition-colors hover:text-gold-300">
                Cardápio completo
              </Link>
            </li>
            <li>
              <Link to="/checkout" className="inline-flex min-h-11 items-center transition-colors hover:text-gold-300">
                Minha sacola
              </Link>
            </li>
            <li>
              <Link to="/admin" className="inline-flex min-h-11 items-center transition-colors hover:text-gold-300">
                Área da loja
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-cream-100/10">
        <div className="mx-auto flex max-w-6xl flex-col gap-1 px-5 py-5 text-xs text-cream-200/55 sm:flex-row sm:items-center sm:justify-between lg:px-8">
          <p>
            Desenvolvido por Papel e Sonhos Informática. WhatsApp:{" "}
            <a
              href="https://wa.me/5521987172463"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-gold-300 underline-offset-2 transition-colors hover:text-gold-100 hover:underline"
            >
              21 98717-2463
            </a>
          </p>
          <p>Pagamento via PIX, dinheiro ou cartão na entrega/retirada.</p>
        </div>
      </div>
    </footer>
  );
}
