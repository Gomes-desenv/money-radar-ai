/** Utilidades de formatação, máscara e segurança (pt-BR). */

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Escapa qualquer valor antes de entrar em templates innerHTML. */
export function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch] ?? ch);
}

const brlInteger = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});
const brlExact = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const decimal1 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const decimal0 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });

function isWhole(value: number): boolean {
  return Math.abs(value - Math.round(value)) < 0.005;
}

/** R$ 8.000 ou R$ 1.234,56 quando há centavos. */
export function brl(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return isWhole(safe) ? brlInteger.format(Math.round(safe)) : brlExact.format(safe);
}

/** Sempre com centavos: R$ 1.170,00. */
export function brlExactValue(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return brlExact.format(safe);
}

/** Formata número em reais para campo de entrada: "1.234,56" (sem R$). */
export function brlInput(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "";
  return brlExact.format(value).replace(/^R\$\s?/, "");
}

/** Máscara de moeda BRL: digita-se apenas números e o campo vira R$ 1.234,56. */
export function maskCurrency(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 11);
  if (!digits) return "";
  const cents = Number(digits);
  if (!Number.isFinite(cents)) return "";
  return `R$ ${brlExact.format(cents / 100).replace(/^R\$\s?/, "")}`;
}

/** Converte texto mascarado ou livre em número (reais). */
export function parseCurrency(raw: string): number {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return 0;
  const value = Number(digits) / 100;
  return Number.isFinite(value) ? value : 0;
}

/** Remove CPF, cartão, telefone e e-mail de textos livres antes de guardar no navegador ou enviar. */
export function redactSensitive(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, "[removido]")
    .replace(/\b(?:\d[ -]?){13,19}\b/g, "[removido]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[removido]")
    .replace(/(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?9?\d{4}[-\s]?\d{4}\b/g, "[removido]");
}

export function parseIntSafe(raw: string, fallback = 0): number {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return fallback;
  const value = Number.parseInt(digits, 10);
  return Number.isFinite(value) ? value : fallback;
}

/** Fração 0.225 -> "22,5%" (ou "23%" com digits=0). */
export function percent(fraction: number, digits = 1): string {
  const safe = Number.isFinite(fraction) ? fraction : 0;
  const pct = safe * 100;
  return `${digits > 0 ? decimal1.format(pct) : decimal0.format(pct)}%`;
}

export function monthsLabel(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const rounded = Math.round(safe * 10) / 10;
  const text = isWhole(rounded) ? String(Math.round(rounded)) : decimal1.format(rounded);
  return Math.abs(rounded) === 1 ? `${text} mês` : `${text} meses`;
}

export function delayLabel(months: number): string {
  const safe = Math.max(0, Number.isFinite(months) ? Math.round(months) : 0);
  if (safe === 0) return "Sem atraso";
  return `+${safe} ${safe === 1 ? "mês" : "meses"}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function uid(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

const dateShortFmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
const dateLongFmt = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatDateShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return dateShortFmt.format(d).replace(".", "");
}

export function formatDateLong(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return dateLongFmt.format(d).replace(/\./g, "");
}

/** Corta texto preservando palavras e adiciona reticências. */
export function shorten(text: string, max: number): string {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, Math.max(1, max - 1));
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.55 ? cut.slice(0, lastSpace) : cut).replace(/[,.;:\s]+$/, "")}…`;
}

export function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}

/** Rótulo amigável de um passo do cenário. */
export function scenarioModeLabel(mode: string): string {
  switch (mode) {
    case "avista":
      return "à vista";
    case "parcelado":
      return "parcelado";
    case "mensal":
      return "todo mês";
    case "corte":
      return "corte mensal";
    default:
      return mode;
  }
}
