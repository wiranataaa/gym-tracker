// Batas lemak harian. Dihitung dari target kalori (bukan disimpan), jadi otomatis ikut kalau target kalori
// berubah (penyesuaian mingguan, mode Ramadan). Murni kode, tanpa AI.
//
// Dasar: lemak 9 kcal/g. Batas atas ±27% dari kalori (di 2.500 kcal = 75 g) cukup buat protein tinggi + karbo
// buat tenaga latihan, tapi nggak kebanyakan buat yang lagi menurunkan lemak perut. Batas bawah ±20% (55 g):
// di bawah itu hormon dan penyerapan vitamin larut lemak mulai terganggu, jadi nggak perlu "ngejar" nol.

export const PERSEN_LEMAK_MAKS = 0.27;
export const PERSEN_LEMAK_MIN = 0.2;
export const KCAL_PER_GRAM_LEMAK = 9;

const ke5 = (n: number) => Math.round(n / 5) * 5;

export type BatasLemak = { minG: number; maksG: number };

export function batasLemak(targetKcal: number): BatasLemak {
  const hitung = (persen: number) => ke5((targetKcal * persen) / KCAL_PER_GRAM_LEMAK);
  return { minG: hitung(PERSEN_LEMAK_MIN), maksG: hitung(PERSEN_LEMAK_MAKS) };
}

/** aman: < 85% batas · hampir: 85–100% · lewat: di atas batas. */
export type StatusLemak = "aman" | "hampir" | "lewat";

export function statusLemak(fatG: number, maksG: number): StatusLemak {
  if (maksG <= 0) return "aman";
  if (fatG > maksG) return "lewat";
  return fatG >= maksG * 0.85 ? "hampir" : "aman";
}

/** Sisa jatah lemak (g), atau berapa gram kelebihannya (negatif). */
export function sisaLemak(fatG: number, maksG: number): number {
  return Math.round((maksG - fatG) * 10) / 10;
}

/** Persen dari batas, tanpa dipotong 100 (kelebihan kelihatan). */
export function persenLemak(fatG: number, maksG: number): number {
  return maksG > 0 ? Math.round((fatG / maksG) * 100) : 0;
}

/** Porsi lemak dari kalori hari itu, dalam persen (0 kalau belum ada kalori). */
export function persenKaloriDariLemak(fatG: number, kcal: number): number {
  return kcal > 0 ? Math.round(((fatG * KCAL_PER_GRAM_LEMAK) / kcal) * 100) : 0;
}

/** Kalimat status singkat buat bot dan app. Angka tanpa desimal berlebih. */
export function kalimatLemak(fatG: number, maksG: number): string {
  const sisa = sisaLemak(fatG, maksG);
  if (sisa < 0) return `${Math.abs(Math.round(sisa))} g over the limit`;
  if (statusLemak(fatG, maksG) === "hampir") return `only ${Math.round(sisa)} g of room left`;
  return `${Math.round(sisa)} g of room left`;
}

export const IKON_LEMAK: Record<StatusLemak, string> = { aman: "🟢", hampir: "🟡", lewat: "🔴" };
