// Semua logika "hari ini" pakai Asia/Jakarta (WIB), bukan UTC.

const TZ = "Asia/Jakarta";

/** Tanggal hari ini di WIB, format "YYYY-MM-DD". */
export function todayWIB(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: TZ }).format(now);
}

/** Jam sekarang di WIB, format "HH:MM" (24 jam). */
export function jamWIB(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
}

/** Hari dalam seminggu untuk tanggal "YYYY-MM-DD": 1 = Senin ... 7 = Minggu. */
export function isoWeekday(date: string): number {
  const d = new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10))).getUTCDay();
  return d === 0 ? 7 : d;
}

const HARI = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export function namaHari(date: string): string {
  return HARI[isoWeekday(date)];
}

const BULAN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-01" -> "Tue, 1 Dec" */
export function tglPendek(date: string): string {
  return `${namaHari(date).slice(0, 3)}, ${parseInt(date.slice(8, 10), 10)} ${BULAN[parseInt(date.slice(5, 7), 10) - 1]}`;
}

/** "2026-12-01" -> "1 Dec" */
export function tglSingkat(date: string): string {
  return `${parseInt(date.slice(8, 10), 10)} ${BULAN[parseInt(date.slice(5, 7), 10) - 1]}`;
}

/** "2027-03-10" -> "10 Mar 2027" */
export function tglLengkap(date: string): string {
  return `${tglSingkat(date)} ${date.slice(0, 4)}`;
}

/** Geser tanggal "YYYY-MM-DD" sebanyak n hari. */
export function addDays(date: string, n: number): string {
  const t = Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) + n * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

/**
 * Betulkan tahun tanggal hasil baca foto. Layar dan struk sering tidak mencantumkan tahun, jadi AI menebaknya.
 * Tanggal di masa depan atau lebih dari 300 hari lalu diganti ke kejadian terakhir tanggal-bulan itu.
 */
export function luruskanTahun(date: string, today: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
  if (date <= today && date >= addDays(today, -300)) return date;
  for (let th = +today.slice(0, 4), i = 0; i < 2; i++, th--) {
    const calon = `${th}${date.slice(4)}`;
    if (calon <= today && addDays(calon, 0) === calon) return calon;
  }
  return date;
}

/** Tampilan berat: 62.5 (tanpa nol berlebih). */
export function fmtKg(n: number): string {
  return String(Number(n.toFixed(2)));
}

export function fmtInt(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}
