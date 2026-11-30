// Hitungan tidur (murni kode, tanpa database): baca jam, hitung durasi, nilai cukup/kurang.
// Jam tidur boleh sebelum tengah malam (23:30) atau sesudahnya (00:30); tanggal tidurnya dicari dari jam bangun.

export const TARGET_TIDUR_JAM = 7;
export const MIN_DURASI_MENIT = 30;
export const MAKS_DURASI_MENIT = 16 * 60;

/** "23:30", "23.30", "2330", "6", "6:05" -> menit sejak tengah malam, atau null kalau bukan jam. */
export function bacaJam(raw: string): number | null {
  const s = raw.trim();
  let jam: number;
  let menit = 0;
  let m: RegExpMatchArray | null;
  if ((m = s.match(/^(\d{1,2})[:.](\d{2})$/))) {
    jam = Number(m[1]);
    menit = Number(m[2]);
  } else if ((m = s.match(/^(\d{2})(\d{2})$/))) {
    jam = Number(m[1]);
    menit = Number(m[2]);
  } else if ((m = s.match(/^(\d{1,2})$/))) {
    jam = Number(m[1]);
  } else {
    return null;
  }
  if (!(jam >= 0 && jam <= 23 && menit >= 0 && menit <= 59)) return null;
  return jam * 60 + menit;
}

export function fmtJam(menitDariTengahMalam: number): string {
  const m = ((menitDariTengahMalam % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Jam "HH:MM" di WIB dari sebuah waktu ISO. */
export function jamWIB(iso: string): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
}

function addDays(date: string, n: number): string {
  const t = Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) + n * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

const wibIso = (date: string, menit: number) => `${date}T${fmtJam(menit)}:00+07:00`;

export type WaktuTidur = { sleptAt: string; wokeAt: string; durasiMenit: number };

/**
 * Susun waktu tidur dari tanggal bangun + jam tidur + jam bangun ("HH:MM").
 * Kalau jam tidur lebih besar dari jam bangun (23:30 -> 06:00) berarti tidurnya malam sebelumnya.
 */
export function susunWaktuTidur(tanggalBangun: string, jamTidur: string, jamBangun: string): { ok: true; waktu: WaktuTidur } | { ok: false; error: string } {
  const t = bacaJam(jamTidur);
  const b = bacaJam(jamBangun);
  if (t == null || b == null) return { ok: false, error: "Couldn’t read those times. Example: 23:30 and 06:00" };
  if (t === b) return { ok: false, error: "Bedtime and wake time can’t be the same" };
  const tanggalTidur = t > b ? addDays(tanggalBangun, -1) : tanggalBangun;
  const sleptAt = wibIso(tanggalTidur, t);
  const wokeAt = wibIso(tanggalBangun, b);
  const durasiMenit = Math.round((new Date(wokeAt).getTime() - new Date(sleptAt).getTime()) / 60_000);
  if (durasiMenit < MIN_DURASI_MENIT) return { ok: false, error: "That sleep is too short, check the times" };
  if (durasiMenit > MAKS_DURASI_MENIT) return { ok: false, error: "That’s more than 16 hours, check the times" };
  return { ok: true, waktu: { sleptAt, wokeAt, durasiMenit } };
}

/** Tebakan tanggal mulai tidur dari tanggal bangun: jam tidur lebih besar dari jam bangun = malam sebelumnya. */
export function tebakTanggalTidur(tanggalBangun: string, jamTidur: string, jamBangun: string): string {
  const t = bacaJam(jamTidur);
  const b = bacaJam(jamBangun);
  return t != null && b != null && t > b ? addDays(tanggalBangun, -1) : tanggalBangun;
}

const tanggalSah = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && addDays(d, 0) === d;

/**
 * Susun waktu tidur dari tanggal DAN jam yang diisi sendiri (formulir di app), jadi nggak ada tebak-tebakan.
 * `sekarang` dipakai menolak waktu bangun yang belum kejadian (toleransi 5 menit).
 */
export function susunWaktuTidurTanggal(
  m: { tanggalTidur: string; jamTidur: string; tanggalBangun: string; jamBangun: string },
  sekarang: Date = new Date(),
): { ok: true; waktu: WaktuTidur } | { ok: false; error: string } {
  const t = bacaJam(m.jamTidur);
  const b = bacaJam(m.jamBangun);
  if (t == null || b == null) return { ok: false, error: "Fill in bedtime and wake time first" };
  if (!tanggalSah(m.tanggalTidur) || !tanggalSah(m.tanggalBangun)) return { ok: false, error: "Fill in both dates first" };
  const sleptAt = wibIso(m.tanggalTidur, t);
  const wokeAt = wibIso(m.tanggalBangun, b);
  const durasiMenit = Math.round((new Date(wokeAt).getTime() - new Date(sleptAt).getTime()) / 60_000);
  if (durasiMenit <= 0) return { ok: false, error: "Wake time must be after bedtime. Check the dates." };
  if (durasiMenit < MIN_DURASI_MENIT) return { ok: false, error: "That sleep is too short, check the dates and times" };
  if (durasiMenit > MAKS_DURASI_MENIT) return { ok: false, error: "That’s more than 16 hours, check the dates" };
  if (new Date(wokeAt).getTime() > sekarang.getTime() + 5 * 60_000) return { ok: false, error: "That wake time hasn’t happened yet. Check the wake date and time." };
  return { ok: true, waktu: { sleptAt, wokeAt, durasiMenit } };
}

/** Waktu mulai tidur ("mau tidur"): nggak boleh jauh di depan, dan nggak lebih lama dari batas durasi. */
export function susunMulaiTidur(tanggal: string, jam: string, sekarang: Date = new Date()): { ok: true; sleptAt: string } | { ok: false; error: string } {
  const t = bacaJam(jam);
  if (t == null || !tanggalSah(tanggal)) return { ok: false, error: "Fill in the bedtime date and time first" };
  const sleptAt = wibIso(tanggal, t);
  const selisihMenit = (sekarang.getTime() - new Date(sleptAt).getTime()) / 60_000;
  if (selisihMenit < -60) return { ok: false, error: "That bedtime is more than an hour away. Log it when you’re about to sleep." };
  if (selisihMenit > MAKS_DURASI_MENIT) return { ok: false, error: "That was more than 16 hours ago. If you’re already up, log it manually." };
  return { ok: true, sleptAt };
}

/**
 * Catatan tidur yang waktunya tumpang tindih dengan rentang baru (null kalau aman).
 * Menempel persis (bangun jam 6, tidur lagi jam 6) nggak dianggap bentrok.
 */
export function cariBentrok<T extends { id: number; sleptAt: string; wokeAt: string }>(daftar: T[], sleptAt: string, wokeAt: string, kecualiId?: number | null): T | null {
  const s = new Date(sleptAt).getTime();
  const w = new Date(wokeAt).getTime();
  return daftar.find((d) => d.id !== kecualiId && s < new Date(d.wokeAt).getTime() && w > new Date(d.sleptAt).getTime()) ?? null;
}

/** Gabungkan beberapa tidur yang bangunnya di hari yang sama: total, tidur utama (terlama), dan sisanya. */
export function ringkasHari<T extends { durasiMenit: number }>(sesi: T[]): { totalMenit: number; utama: T; lain: T[] } | null {
  if (sesi.length === 0) return null;
  const utama = sesi.reduce((a, b) => (b.durasiMenit > a.durasiMenit ? b : a));
  return { totalMenit: sesi.reduce((a, s) => a + s.durasiMenit, 0), utama, lain: sesi.filter((s) => s !== utama) };
}

/** Total menit tidur per tanggal bangun. */
export function totalPerHari(sesi: { tanggalBangun: string; durasiMenit: number }[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of sesi) m.set(s.tanggalBangun, (m.get(s.tanggalBangun) ?? 0) + s.durasiMenit);
  return m;
}

/** 390 -> "6h 30m"; 420 -> "7h" */
export function fmtDurasi(menit: number): string {
  const j = Math.floor(menit / 60);
  const m = menit % 60;
  if (j === 0) return `${m}m`;
  return m === 0 ? `${j}h` : `${j}h ${m}m`;
}

export const jamDesimal = (menit: number) => Math.round((menit / 60) * 10) / 10;

export type NilaiTidur = { level: "kurang" | "pas" | "cukup"; label: string };

/** Cukup = >= target (7 jam); pas = 6-7 jam; kurang = < 6 jam. */
export function nilaiTidur(menit: number, targetJam = TARGET_TIDUR_JAM): NilaiTidur {
  if (menit >= targetJam * 60) return { level: "cukup", label: "Enough" };
  if (menit >= (targetJam - 1) * 60) return { level: "pas", label: "A bit short" };
  return { level: "kurang", label: "Too little" };
}

export type TebakanTidur = { jamTidur: string; jamBangun: string; catatan: string };

const KATA_SAMBUNG = new Set(["jam", "tidur", "bangun", "sampai", "s/d", "sd", "-", "–", "→", "ke", "dan", "lalu", "terus", "pukul", "wib", "sleep", "slept", "bed", "from", "to", "until", "till", "woke", "wake", "up", "at", "and"]);

/**
 * Baca argumen /tidur: "23:30 6:00 nyenyak banget" -> tidur 23:30, bangun 06:00, catatan "nyenyak banget".
 * Dua token jam pertama dipakai (tidur dulu, lalu bangun); sisanya jadi catatan.
 */
export function bacaTidurTeks(arg: string): TebakanTidur | null {
  const jam: number[] = [];
  const sisa: string[] = [];
  for (const tok of arg.trim().split(/\s+/).filter(Boolean)) {
    const bersih = tok.replace(/[,;]+$/g, "");
    if (jam.length < 2) {
      const j = bacaJam(bersih);
      if (j != null) {
        jam.push(j);
        continue;
      }
      if (KATA_SAMBUNG.has(bersih.toLowerCase())) continue;
    }
    sisa.push(tok);
  }
  if (jam.length < 2) return null;
  return { jamTidur: fmtJam(jam[0]), jamBangun: fmtJam(jam[1]), catatan: sisa.join(" ").trim().slice(0, 300) };
}

/** Rata-rata durasi (menit) dari daftar; null kalau kosong. */
export function rataMenit(durasi: number[]): number | null {
  if (durasi.length === 0) return null;
  return Math.round(durasi.reduce((a, b) => a + b, 0) / durasi.length);
}
