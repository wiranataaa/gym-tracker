// Format dan baca angka rupiah. Murni kode, tanpa database.

const UNIT: Record<string, number> = { rb: 1e3, ribu: 1e3, k: 1e3, jt: 1e6, juta: 1e6 };
const GROUPED = /^\d{1,3}(?:[.,]\d{3})+$/;
const DESIMAL = /^\d+[.,]\d{1,2}$/;
const TOKEN = /^(rp\.?)?(\d[\d.,]*)(rb|ribu|k|jt|juta)?$/;

/** Batas wajar satu transaksi (100 miliar), sama dengan batas di database. */
export const MAKS_RP = 100_000_000_000;

const bersih = (s: string) => s.toLowerCase().replace(/^\+/, "").replace(/[,;:!?]+$/, "").replace(/\.$/, "");

/** "Rp 1.500.000" */
export function fmtRp(n: number): string {
  const neg = n < 0;
  const s = String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${neg ? "-" : ""}Rp ${s}`;
}

/** Ringkas: 25 rb, 1,5 jt, 2,3 M (miliar). Buat ruang sempit (tombol, grafik). */
export function fmtRpRingkas(n: number): string {
  const a = Math.abs(Math.round(n));
  const tanda = n < 0 ? "-" : "";
  const satu = (x: number) => String(Math.round(x * 10) / 10).replace(".", ",");
  if (a >= 1e9) return `${tanda}${satu(a / 1e9)} M`;
  if (a >= 1e6) return `${tanda}${satu(a / 1e6)} jt`;
  if (a >= 1e3) return `${tanda}${satu(a / 1e3)} rb`;
  return `${tanda}${a}`;
}

function nilai(s: string, adaUnit: boolean, adaRp: boolean): number | null {
  if (GROUPED.test(s)) return Number(s.replace(/[.,]/g, ""));
  if (adaUnit && DESIMAL.test(s)) return Number(s.replace(",", "."));
  if (/^\d+$/.test(s)) {
    const n = Number(s);
    return adaUnit || adaRp || n >= 1000 ? n : null;
  }
  return null;
}

export type UangDitemukan = { mulai: number; panjang: number; idr: number };

/**
 * Cari jumlah uang pertama di daftar kata: 25rb, 25k, 1,5jt, 25.000, Rp 25.000, 25000, "25 rb".
 * Angka kecil tanpa satuan (60, 10, 2) bukan uang, jadi "bench 60x10" nggak pernah kebaca sebagai uang.
 */
export function cariUang(tokens: string[], dari = 0): UangDitemukan | null {
  for (let i = dari; i < tokens.length; i++) {
    const t = bersih(tokens[i]);
    let adaRp = false;
    let mulai = i;
    let isi = t;
    if ((t === "rp" || t === "rp.") && i + 1 < tokens.length) {
      adaRp = true;
      isi = bersih(tokens[i + 1]);
      mulai = i;
    }
    const m = TOKEN.exec(adaRp ? isi : t);
    if (!m) continue;
    adaRp = adaRp || !!m[1];
    let unit = m[3] as string | undefined;
    let panjang = adaRp && (t === "rp" || t === "rp.") ? 2 : 1;
    const nextIdx = mulai + panjang;
    if (!unit && nextIdx < tokens.length && UNIT[bersih(tokens[nextIdx])]) {
      unit = bersih(tokens[nextIdx]);
      panjang += 1;
    }
    const n = nilai(m[2], !!unit, adaRp);
    if (n == null) continue;
    const idr = Math.round(n * (unit ? UNIT[unit] : 1));
    if (!(idr > 0) || idr > MAKS_RP) continue;
    return { mulai, panjang, idr };
  }
  return null;
}

/** Ada jumlah uang di teks ini? Dipakai bot buat bedain "warteg 25rb" dari catatan latihan. */
export function adaUang(text: string): boolean {
  return cariUang(text.trim().split(/\s+/)) != null;
}

/** Baca satu angka rupiah dari kolom isian ("1,5jt", "25.000", "25000", "Rp 25rb"). null kalau bukan angka. */
export function bacaRp(text: string): number | null {
  const tokens = text.trim().split(/\s+/);
  const h = cariUang(tokens);
  if (h && h.mulai === 0 && h.panjang === tokens.length) return h.idr;
  const polos = text.trim().replace(/^rp\.?\s*/i, "");
  if (/^\d+$/.test(polos)) {
    const n = Number(polos);
    return n > 0 && n <= MAKS_RP ? n : null;
  }
  return null;
}
