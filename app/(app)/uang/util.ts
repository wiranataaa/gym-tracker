import { labelSiklus } from "@/lib/finance/hitung.ts";

/** "December 2026" (bulan kalender) atau "25 Dec – 24 Jan" (siklus gajian). */
export const labelBulan = (b: string, mulai = 1) => labelSiklus(b, mulai);

/** ?m=YYYY-MM dari alamat; di luar bentuk atau melewati `maks` = bulan ini. */
export function pilihBulan(m: string | undefined, bulanIni: string, maks: string = bulanIni): string {
  return m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) && m <= maks ? m : bulanIni;
}
