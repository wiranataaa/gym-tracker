import type { StrukData } from "../ai/struk.ts";
import { addDays } from "../time.ts";
import { metodeDariTeks, type Metode } from "./metode.ts";
import { akunDariTeks, kunciIngatan, parsePesan, type AkunRef, type KatRef } from "./parse.ts";

// Ubah hasil baca struk (AI cuma membaca) jadi isian transaksi yang siap dicek Nata.
// Pemilihan kategori, rekening, tanggal, dan cara bayar dilakukan kode di sini, bukan AI.

export type IsianStruk = {
  jumlah: number;
  catatan: string;
  tanggal: string;
  kategoriId: number | null;
  akunId: number;
  metode: Metode | null;
  /** cara bayar yang tertulis di struk, kalau bukan salah satu rekening/metode yang dikenal */
  metodeTeks: string;
  /** true kalau rekeningnya ditebak dari struk/caption (false = pakai rekening utama) */
  akunDikenali: boolean;
};

export function siapkanDariStruk(
  d: StrukData,
  o: { akun: AkunRef[]; kategori: KatRef[]; ingat: Map<string, number>; today: string; caption?: string },
): IsianStruk | null {
  if (!d.ada_transaksi || !(d.jumlah_rp > 0)) return null;
  const catatan = (d.catatan || d.toko || "").trim();
  const dariAi = o.kategori.find((c) => c.kind === "expense" && c.name.toLowerCase() === d.kategori.trim().toLowerCase())?.id ?? null;
  const tebak = parsePesan(`${catatan} ${d.jumlah_rp}`, { akun: o.akun, kategori: o.kategori, ingat: o.ingat, today: o.today });
  // urutan: yang pernah dikoreksi Nata > kata kunci (sesuai pos Nata) > tebakan AI
  const kategoriId = o.ingat.get(kunciIngatan(catatan)) ?? (tebak.ok ? tebak.kategoriId : null) ?? dariAi;

  const dikenali = akunDariTeks(o.caption ?? "", o.akun) ?? akunDariTeks(d.metode, o.akun);
  const utama = o.akun.find((a) => a.isDefault && a.kind !== "paylater") ?? o.akun.find((a) => a.kind !== "paylater") ?? o.akun[0];
  const akun = dikenali ?? utama;
  if (!akun) return null;

  const tanggal = /^\d{4}-\d{2}-\d{2}$/.test(d.tanggal) && d.tanggal <= o.today && d.tanggal >= addDays(o.today, -60) ? d.tanggal : o.today;
  return {
    jumlah: Math.round(d.jumlah_rp),
    catatan,
    tanggal,
    kategoriId,
    akunId: akun.id,
    metode: metodeDariTeks(`${d.metode} ${o.caption ?? ""}`),
    metodeTeks: d.metode.trim(),
    akunDikenali: !!dikenali,
  };
}
