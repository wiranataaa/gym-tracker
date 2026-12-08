// Detail kardio treadmill: menit + incline (%) + kecepatan (km/jam). Murni kode, gampang dites.

export type DetailKardio = { inclinePct: number | null; speedKmh: number | null };

export const INCLINE_MAKS = 30;
export const SPEED_MIN = 1;
export const SPEED_MAKS = 25;

const satuDesimal = (n: number) => Math.round(n * 10) / 10;
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** null = kosong (boleh). undefined = angkanya nggak masuk akal. */
export function rapikanIncline(n: number | null): number | null | undefined {
  if (n == null) return null;
  if (!Number.isFinite(n) || n < 0 || n > INCLINE_MAKS) return undefined;
  return satuDesimal(n);
}

export function rapikanSpeed(n: number | null): number | null | undefined {
  if (n == null || n === 0) return null;
  if (!Number.isFinite(n) || n < SPEED_MIN || n > SPEED_MAKS) return undefined;
  return satuDesimal(n);
}

/** "20 min · incline 10% · 5.5 km/h" (bagian yang kosong nggak ditulis). */
export function teksKardio(menit: number, d: DetailKardio | null): string {
  const bagian = [`${menit} min`];
  if (d?.inclinePct != null) bagian.push(`incline ${fmt(d.inclinePct)}%`);
  if (d?.speedKmh != null) bagian.push(`${fmt(d.speedKmh)} km/h`);
  return bagian.join(" · ");
}

export type PerintahKardio = { menit: number; inclinePct: number | null; speedKmh: number | null };

/**
 * Baca teks setelah kata "cardio" di bot. Yang dikenali:
 *   "20"                         → 20 menit
 *   "20 10 5.5"                  → menit, incline, speed (urutan)
 *   "20 incline 10 speed 5,5"    → pakai label (urutan bebas)
 *   "20 i10 s5.5", "20min 10% 5.5kmh"
 * Hasil "salah" kalau ada angka di luar batas atau bentuknya nggak dikenali.
 */
export function bacaPerintahKardio(teks: string): PerintahKardio | "salah" {
  const s = teks.toLowerCase().replace(/(\d),(\d)/g, "$1.$2").trim();
  if (!s) return "salah";
  const pola = /(?:\b(incline|inc|speed|spd|i|s)\s*)?(\d+(?:\.\d+)?)\s*(%|km\/?h|kmh|kph|minutes|minute|menit|mins|min|m)?(?![\w.])/g;
  const hasil: { menit?: number; incline?: number; speed?: number } = {};
  const urutan: number[] = [];
  let dipakai = "";
  for (const m of s.matchAll(pola)) {
    dipakai += m[0];
    const n = Number(m[2]);
    const label = m[1];
    const akhir = m[3];
    if (label === "incline" || label === "inc" || label === "i" || akhir === "%") hasil.incline = n;
    else if (label === "speed" || label === "spd" || label === "s" || (akhir && /^k/.test(akhir))) hasil.speed = n;
    else if (akhir) hasil.menit = n;
    else urutan.push(n);
  }
  // Ada kata lain yang nggak dikenali (misal "cardio jalan") → jangan ditebak
  if (s.replace(/\s+/g, "").length !== dipakai.replace(/\s+/g, "").length) return "salah";
  for (const n of urutan) {
    if (hasil.menit == null) hasil.menit = n;
    else if (hasil.incline == null) hasil.incline = n;
    else if (hasil.speed == null) hasil.speed = n;
    else return "salah";
  }
  const menit = hasil.menit;
  if (menit == null || !Number.isInteger(menit) || menit < 0 || menit > 240) return "salah";
  const inclinePct = rapikanIncline(hasil.incline ?? null);
  const speedKmh = rapikanSpeed(hasil.speed ?? null);
  if (inclinePct === undefined || speedKmh === undefined) return "salah";
  return { menit, inclinePct, speedKmh };
}
