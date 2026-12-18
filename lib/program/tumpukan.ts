// Tumpukan beban cable machine di gym (pelat besi + pin): beban cuma bisa di angka tertentu,
// jadi target nggak boleh angka yang tidak ada di mesin (misal 46 kg padahal pilihannya 42 atau 51).
// Daftar ini dibaca dari foto tumpukan mesin Nata (Fithub Tebet).

export const TUMPUKAN_KABEL_KG = [12, 18, 24, 30, 36, 42, 51, 60, 69, 78, 87, 96];

const EPS = 1e-9;

/**
 * Tumpukan yang berlaku untuk gerakan ini, atau null kalau bukan cable machine. Dipakai hanya kalau beban
 * terakhir memang ada di tumpukan; kalau tidak (mesin lain dengan pilihan beban berbeda), target tetap normal.
 */
export function tumpukanUntuk(equipment: string, bodyweight: boolean, bebanTerakhir: number | null): number[] | null {
  if (bodyweight || bebanTerakhir == null) return null;
  if (!/cable/i.test(equipment)) return null;
  return TUMPUKAN_KABEL_KG.some((w) => Math.abs(w - bebanTerakhir) < EPS) ? TUMPUKAN_KABEL_KG : null;
}

/** Beban tumpukan terdekat dengan nilai itu. */
export function terdekat(tumpukan: number[], nilai: number): number {
  return tumpukan.reduce((a, b) => (Math.abs(b - nilai) < Math.abs(a - nilai) ? b : a));
}

/** Beban tumpukan satu pelat di atas nilai itu (nilai sendiri kalau sudah paling berat). */
export function naikDari(tumpukan: number[], nilai: number): number {
  return tumpukan.find((w) => w > nilai + EPS) ?? nilai;
}

/** Beban tumpukan satu pelat di bawah nilai itu (nilai sendiri kalau sudah paling ringan). */
export function turunDari(tumpukan: number[], nilai: number): number {
  const lebihRingan = tumpukan.filter((w) => w < nilai - EPS);
  return lebihRingan.length > 0 ? lebihRingan[lebihRingan.length - 1] : nilai;
}
