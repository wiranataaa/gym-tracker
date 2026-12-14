// Cara bayar (di luar rekening sumber) dan fungsi rekening. Konstanta dan label saja.

export const METODE = ["qris", "transfer", "debit", "cash", "other"] as const;
export type Metode = (typeof METODE)[number];

export const LABEL_METODE: Record<Metode, string> = { qris: "QRIS", transfer: "Bank transfer", debit: "Debit card", cash: "Cash", other: "Other" };
export const IKON_METODE: Record<Metode, string> = { qris: "📱", transfer: "🏦", debit: "💳", cash: "💵", other: "•" };

export const FUNGSI = ["daily", "savings", "emergency", "other"] as const;
export type Fungsi = (typeof FUNGSI)[number];

export const LABEL_FUNGSI: Record<Fungsi, string> = { daily: "Daily spending", savings: "Savings", emergency: "Emergency fund", other: "Other" };
export const IKON_FUNGSI: Record<Fungsi, string> = { daily: "🛒", savings: "🐖", emergency: "🛟", other: "📁" };

export const bacaMetode = (v: unknown): Metode | null => ((METODE as readonly string[]).includes(String(v)) ? (v as Metode) : null);
export const bacaFungsi = (v: unknown): Fungsi => ((FUNGSI as readonly string[]).includes(String(v)) ? (v as Fungsi) : "other");

/** Tebak cara bayar dari teks bebas (misal tulisan di struk atau bukti bayar). */
export function metodeDariTeks(teks: string): Metode | null {
  const t = teks.toLowerCase();
  if (/qris|scan/.test(t)) return "qris";
  if (/debit/.test(t)) return "debit";
  if (/tunai|cash/.test(t)) return "cash";
  if (/transfer|m-?banking|bi-?fast|virtual account|\bva\b/.test(t)) return "transfer";
  return null;
}
