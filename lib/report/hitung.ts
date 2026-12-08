import type { Fase } from "../program/fase.ts";
// Hitungan laporan mingguan. Murni kode, tanpa AI.

function toDay(date: string): number {
  return Math.round(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 86_400_000);
}

/** Senin dari minggu yang memuat tanggal ini (minggu = Senin sampai Minggu). */
export function awalMinggu(date: string): string {
  const d = toDay(date);
  const dow = (((d + 3) % 7) + 7) % 7; // 1970-01-01 hari Kamis; 0 = Senin
  return new Date((d - dow) * 86_400_000).toISOString().slice(0, 10);
}

export function geser(date: string, n: number): string {
  return new Date((toDay(date) + n) * 86_400_000).toISOString().slice(0, 10);
}

/** Skor konsistensi % = sesi selesai / target sesi per minggu (maksimal 100). */
export function skorKonsistensi(sesiSelesai: number, targetPerMinggu: number): number {
  if (!(targetPerMinggu > 0)) return 0;
  return Math.min(100, Math.round((sesiSelesai / targetPerMinggu) * 100));
}

/** Jumlah sesi per minggu (kunci = tanggal Senin) dari daftar tanggal sesi selesai. */
export function sesiPerMinggu(tanggalSesi: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of tanggalSesi) {
    const k = awalMinggu(t);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

/**
 * Streak minggu konsisten: berapa minggu berturut-turut (mundur dari minggu yang baru selesai)
 * jumlah sesinya >= target. `mingguIni` = Senin minggu yang dilaporkan.
 */
export function streakMinggu(perMinggu: Map<string, number>, mingguIni: string, target: number): number {
  let n = 0;
  let w = mingguIni;
  while ((perMinggu.get(w) ?? 0) >= target && n < 520) {
    n++;
    w = geser(w, -7);
  }
  return n;
}

export type Penyesuaian = {
  kcalBaru: number;
  berubah: boolean;
  alasan: string;
};

export const LANGKAH_KCAL = 150;
export const KCAL_MIN = 2000;
export const KCAL_MAKS = 3600;

/**
 * Aturan penyesuaian kalori mingguan (CLAUDE.md 6.4), memakai laju dari rata-rata bergerak 7 hari:
 *  - naik < 0,2 kg/minggu selama 2 minggu -> +150 kcal
 *  - naik > 0,5 kg/minggu                  -> -150 kcal
 *  - di antaranya                          -> tetap
 * Mode Ramadan: target dijaga (maintenance), nggak diubah otomatis.
 */
export function sesuaikanKalori(args: {
  kcalSekarang: number;
  lajuMingguIni: number | null;
  lajuMingguLalu: number | null;
  ramadan: boolean;
  /** bawaan "bulk" */
  fase?: Fase;
}): Penyesuaian {
  const { kcalSekarang, lajuMingguIni: now, lajuMingguLalu: prev, ramadan, fase = "bulk" } = args;
  const tetap = (alasan: string): Penyesuaian => ({ kcalBaru: kcalSekarang, berubah: false, alasan });

  if (ramadan) return tetap("Ramadan mode is on: the target is held, no auto-adjustment.");
  if (now == null) return tetap("Not enough weigh-ins yet (needs a 7-day average in two consecutive weeks).");
  if (fase === "recomp") return sesuaikanRecomp(kcalSekarang, now, prev, tetap);

  if (now > 0.5) {
    const baru = Math.max(KCAL_MIN, kcalSekarang - LANGKAH_KCAL);
    return baru === kcalSekarang
      ? tetap("Gaining too fast, but the target is already at the safe minimum.")
      : { kcalBaru: baru, berubah: true, alasan: `Up ${now} kg this week (above 0.5). Target drops ${LANGKAH_KCAL} kcal so more of it is muscle, not fat.` };
  }

  if (now < 0.2 && prev != null && prev < 0.2) {
    const baru = Math.min(KCAL_MAKS, kcalSekarang + LANGKAH_KCAL);
    return baru === kcalSekarang
      ? tetap("Gaining slowly, but the target is already at the safe maximum.")
      : { kcalBaru: baru, berubah: true, alasan: `Gain below 0.2 kg/week for 2 weeks in a row (${prev} and ${now}). Target goes up ${LANGKAH_KCAL} kcal.` };
  }

  if (now < 0.2) return tetap(`Up ${now} kg this week, below 0.2. If next week is slow too, the target goes up ${LANGKAH_KCAL} kcal.`);
  return tetap(`Pace of ${now} kg/week is within 0.2-0.5. Target stays.`);
}

/**
 * Recomp (berat dijaga): turun pelan nggak apa-apa (lemak yang turun), naik terus berarti surplus.
 *  - naik > 0,5 kg/minggu, atau > 0,25 kg/minggu 2 minggu berturut-turut -> -150 kcal
 *  - turun > 0,5 kg/minggu (terlalu cepat, otot bisa ikut hilang)          -> +150 kcal
 *  - di antaranya                                                          -> tetap
 */
function sesuaikanRecomp(kcal: number, now: number, prev: number | null, tetap: (a: string) => Penyesuaian): Penyesuaian {
  if (now > 0.5 || (now > 0.25 && prev != null && prev > 0.25)) {
    const baru = Math.max(KCAL_MIN, kcal - LANGKAH_KCAL);
    const kenapa = now > 0.5 ? `Up ${now} kg this week` : `Up ${prev} and ${now} kg the last 2 weeks`;
    return baru === kcal
      ? tetap(`${kenapa}, but the target is already at the safe minimum.`)
      : { kcalBaru: baru, berubah: true, alasan: `${kenapa}. Recomp means holding weight, so the target drops ${LANGKAH_KCAL} kcal.` };
  }
  if (now < -0.5) {
    const baru = Math.min(KCAL_MAKS, kcal + LANGKAH_KCAL);
    return baru === kcal
      ? tetap(`Down ${-now} kg this week, but the target is already at the safe maximum.`)
      : { kcalBaru: baru, berubah: true, alasan: `Down ${-now} kg this week (faster than 0.5). Target goes up ${LANGKAH_KCAL} kcal so you keep your muscle.` };
  }
  if (now > 0.25) return tetap(`Up ${now} kg this week. If it’s up again next week, the target drops ${LANGKAH_KCAL} kcal.`);
  return tetap(`Weight change ${now >= 0 ? "+" : ""}${now} kg/week: holding steady, good for recomp. Target stays.`);
}

/**
 * Gerakan stagnan: minimal 4 sesi, dan 3 sesi terakhir nggak ada yang melampaui
 * estimasi 1RM terbaik sebelum 3 sesi itu.
 */
export function stagnan(e1rmPerSesi: number[]): boolean {
  if (e1rmPerSesi.length < 4) return false;
  const terakhir = e1rmPerSesi.slice(-3);
  const sebelumnya = Math.max(...e1rmPerSesi.slice(0, -3));
  return Math.max(...terakhir) <= sebelumnya;
}
