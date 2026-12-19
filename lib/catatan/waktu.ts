// Logika murni untuk Notes: tag, baca tanggal dari teks ("besok 14:30 bayar listrik"),
// kapan pengingat jatuh tempo, dan runtutan jurnal. Semua dihitung kode, tanpa AI.

import { addDays } from "../time.ts";

export type Ulang = "none" | "weekly" | "monthly" | "yearly";

const MS_HARI = 86_400_000;

function utc(date: string): number {
  return Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10));
}
const dua = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${dua(m)}-${dua(d)}`;
const hariDalamBulan = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Selisih hari: b - a. */
export function selisihHari(a: string, b: string): number {
  return Math.round((utc(b) - utc(a)) / MS_HARI);
}

/** Tanggal valid (misal 31 Feb ditolak). */
export function tanggalValid(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const y = +date.slice(0, 4);
  const m = +date.slice(5, 7);
  const d = +date.slice(8, 10);
  return y >= 2020 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= hariDalamBulan(y, m);
}

// ---------- Tag ----------

/** Tag dari #kata di teks (huruf kecil, unik, maksimal 10). */
export function ambilTag(teks: string): string[] {
  const hasil: string[] = [];
  for (const m of teks.matchAll(/(?:^|\s)#([\p{L}\p{N}_-]{1,30})/gu)) {
    const t = m[1].toLowerCase();
    if (!hasil.includes(t)) hasil.push(t);
    if (hasil.length >= 10) break;
  }
  return hasil;
}

// ---------- Baca tanggal dari teks ----------

const BULAN: Record<string, number> = {
  jan: 1, january: 1, januari: 1, feb: 2, february: 2, februari: 2, mar: 3, march: 3, maret: 3, apr: 4, april: 4,
  may: 5, mei: 5, jun: 6, june: 6, juni: 6, jul: 7, july: 7, juli: 7, aug: 8, august: 8, agu: 8, agt: 8, agustus: 8,
  sep: 9, sept: 9, september: 9, oct: 10, october: 10, okt: 10, oktober: 10, nov: 11, november: 11, dec: 12, december: 12, des: 12, desember: 12,
};
const HARI_NAMA: Record<string, number> = {
  mon: 1, monday: 1, senin: 1, tue: 2, tues: 2, tuesday: 2, selasa: 2, wed: 3, wednesday: 3, rabu: 3, thu: 4, thur: 4, thurs: 4, thursday: 4, kamis: 4,
  fri: 5, friday: 5, jumat: 5, sat: 6, saturday: 6, sabtu: 6, sun: 7, sunday: 7, minggu: 7, ahad: 7,
};

export type Kapan = { tanggal: string; jam: string | null; sisa: string };

function pilihTahun(d: number, m: number, tahun: number | null, today: string): string | null {
  const ty = +today.slice(0, 4);
  const buat = (y: number) => (d >= 1 && m >= 1 && m <= 12 && d <= hariDalamBulan(y, m) ? iso(y, m, d) : null);
  if (tahun != null) return buat(tahun < 100 ? 2000 + tahun : tahun);
  const ini = buat(ty);
  if (ini && ini >= today) return ini;
  return buat(ty + 1);
}

/** Baca "kapan" di awal teks, lalu jam (opsional). Null kalau awal teks bukan tanggal. */
export function bacaKapan(teks: string, today: string): Kapan | null {
  const t = teks.trim();
  let tanggal: string | null = null;
  let sisa = t;
  let m: RegExpMatchArray | null;

  if ((m = t.match(/^(\d{4})-(\d{2})-(\d{2})(?=\s|$)/))) {
    tanggal = tanggalValid(m[0]) ? m[0] : null;
    sisa = t.slice(m[0].length);
  } else if ((m = t.match(/^(hari ?ini|today|tonight|nanti malam)(?=\s|$)/i))) {
    tanggal = today;
    sisa = t.slice(m[0].length);
  } else if ((m = t.match(/^(besok|bsk|tomorrow|tmrw)(?=\s|$)/i))) {
    tanggal = addDays(today, 1);
    sisa = t.slice(m[0].length);
  } else if ((m = t.match(/^(lusa)(?=\s|$)/i))) {
    tanggal = addDays(today, 2);
    sisa = t.slice(m[0].length);
  } else if ((m = t.match(/^\+?(\d{1,3})\s?(d|day|days|hari|w|wk|week|weeks|minggu|mo|month|months|bulan)(?=\s|$)/i))) {
    const n = +m[1];
    const u = m[2].toLowerCase();
    if (/^(d|day|days|hari)$/.test(u)) tanggal = addDays(today, n);
    else if (/^(w|wk|week|weeks|minggu)$/.test(u)) tanggal = addDays(today, n * 7);
    else tanggal = tambahBulan(today, n);
    sisa = t.slice(m[0].length);
  } else if ((m = t.match(/^(?:next\s+|depan\s+)?([a-z]{3,9})(?=\s|$)/i)) && HARI_NAMA[m[1].toLowerCase()]) {
    const target = HARI_NAMA[m[1].toLowerCase()];
    const sekarang = ((new Date(utc(today)).getUTCDay() + 6) % 7) + 1;
    const geser = ((target - sekarang + 7) % 7) || 7;
    tanggal = addDays(today, geser);
    sisa = t.slice(m[0].length);
  } else if ((m = t.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?(?=\s|$)/))) {
    tanggal = pilihTahun(+m[1], +m[2], m[3] ? +m[3] : null, today);
    sisa = t.slice(m[0].length);
  } else if ((m = t.match(/^(\d{1,2})\s?([a-z]{3,9})(?:\s+(\d{4}))?(?=\s|$)/i)) && BULAN[m[2].toLowerCase()]) {
    tanggal = pilihTahun(+m[1], BULAN[m[2].toLowerCase()], m[3] ? +m[3] : null, today);
    sisa = t.slice(m[0].length);
  } else if ((m = t.match(/^([a-z]{3,9})\s(\d{1,2})(?:,?\s+(\d{4}))?(?=\s|$)/i)) && BULAN[m[1].toLowerCase()]) {
    tanggal = pilihTahun(+m[2], BULAN[m[1].toLowerCase()], m[3] ? +m[3] : null, today);
    sisa = t.slice(m[0].length);
  }
  if (!tanggal) return null;

  // Jam opsional tepat setelah tanggal: "14:30", "@14.30", "jam 9:00", "at 7:15pm"
  let jam: string | null = null;
  const j = sisa.match(/^\s*(?:@|at\s+|jam\s+|pukul\s+)?(\d{1,2})[:.](\d{2})\s*(am|pm)?(?=\s|$)/i);
  if (j) {
    let h = +j[1];
    const mn = +j[2];
    const ap = j[3]?.toLowerCase();
    if (ap === "pm" && h < 12) h += 12;
    if (ap === "am" && h === 12) h = 0;
    if (h <= 23 && mn <= 59) {
      jam = `${dua(h)}:${dua(mn)}`;
      sisa = sisa.slice(j[0].length);
    }
  }
  return { tanggal, jam, sisa: sisa.trim() };
}

function tambahBulan(date: string, n: number): string {
  const y0 = +date.slice(0, 4);
  const m0 = +date.slice(5, 7) - 1 + n;
  const y = y0 + Math.floor(m0 / 12);
  const m = (((m0 % 12) + 12) % 12) + 1;
  return iso(y, m, Math.min(+date.slice(8, 10), hariDalamBulan(y, m)));
}

// ---------- Pengingat ----------

export type ReminderLite = { id: number; remind_date: string; repeat: Ulang; alerts: number[]; is_done: boolean };

/** Kejadian berikutnya yang belum lewat (>= hari ini). Yang tidak berulang: tanggalnya sendiri. */
export function kejadianBerikut(tanggal: string, ulang: Ulang, today: string): string {
  if (ulang === "none" || tanggal >= today) return tanggal;
  if (ulang === "weekly") {
    const k = Math.ceil(selisihHari(tanggal, today) / 7);
    return addDays(tanggal, k * 7);
  }
  if (ulang === "monthly") {
    let k = Math.max(0, (+today.slice(0, 4) - +tanggal.slice(0, 4)) * 12 + (+today.slice(5, 7) - +tanggal.slice(5, 7)) - 1);
    let hasil = tambahBulan(tanggal, k);
    while (hasil < today) hasil = tambahBulan(tanggal, ++k);
    return hasil;
  }
  let y = +today.slice(0, 4);
  const buat = (yy: number) => iso(yy, +tanggal.slice(5, 7), Math.min(+tanggal.slice(8, 10), hariDalamBulan(yy, +tanggal.slice(5, 7))));
  let hasil = buat(y);
  if (hasil < today) hasil = buat(++y);
  return hasil;
}

export type JatuhTempo = { occurrence: string; alertDays: number };

/** Pengingat yang harus dikirim sekarang. Kunci "occurrence|alertDays" yang sudah terkirim dilewati. */
export function perluDikirim(r: ReminderLite, today: string, sudah: Set<string>): JatuhTempo[] {
  if (r.is_done) return [];
  const occ = kejadianBerikut(r.remind_date, r.repeat, today);
  const hasil: JatuhTempo[] = [];
  if (today <= occ) {
    for (const a of [...new Set(r.alerts)].sort((x, y) => y - x)) {
      if (today >= addDays(occ, -a) && !sudah.has(`${occ}|${a}`)) hasil.push({ occurrence: occ, alertDays: a });
    }
    // Kalau beberapa pemberitahuan menumpuk (cron terlewat), kirim yang paling dekat saja
    return hasil.length > 1 ? [hasil[hasil.length - 1]] : hasil;
  }
  // Lewat tanggal dan belum selesai: satu pemberitahuan "terlewat" dalam 3 hari
  if (r.repeat === "none" && selisihHari(occ, today) <= 3 && !sudah.has(`${occ}|-1`)) hasil.push({ occurrence: occ, alertDays: -1 });
  return hasil;
}

/** "today", "tomorrow", "in 3 days", atau "Fri 25 Dec" kalau lebih dari seminggu. */
export function kapanTeks(tanggal: string, today: string): string {
  const d = selisihHari(today, tanggal);
  if (d === 0) return "today";
  if (d === 1) return "tomorrow";
  if (d === -1) return "yesterday";
  if (d > 1 && d <= 7) return `in ${d} days`;
  if (d < -1) return `${-d} days ago`;
  return "";
}

// ---------- Pengingat tepat jam ----------

/** Kunci di reminder_log untuk ping jam persis (beda dari H-N dan "terlewat"). */
export const KODE_PING_JAM = -2;

/** Ping jam persis jatuh tempo: hari ini, jam sudah lewat (atau pas), dan belum dikirim. */
export function waktuPingTiba(tanggal: string | null, jam: string | null, today: string, sekarang: string): boolean {
  if (!tanggal || !jam) return false;
  return tanggal === today && jam.slice(0, 5) <= sekarang;
}

/** Berapa menit sejak jam tujuan sampai sekarang (keduanya "HH:MM", hari yang sama). */
export function menitTelat(jam: string, sekarang: string): number {
  const m = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  return m(sekarang) - m(jam);
}

// ---------- Jurnal ----------

/** Berapa hari beruntun menulis jurnal (hari ini boleh belum, asal kemarin ada). */
export function runutanJurnal(tanggal: string[], today: string): number {
  const ada = new Set(tanggal);
  let hari = ada.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (ada.has(hari)) {
    n++;
    hari = addDays(hari, -1);
  }
  return n;
}
