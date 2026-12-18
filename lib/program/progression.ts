import { naikDari, terdekat, turunDari } from "./tumpukan.ts";
import type { ExerciseSession, Scheme, Target, WorkingSet } from "./types.ts";

// Aturan double progression (lihat CLAUDE.md bagian 6.3):
//  - Semua set mencapai batas atas reps (dan RPE <= 8 kalau diisi) -> naik beban.
//  - Belum -> beban sama, target +1 rep.
//  - Gagal capai batas bawah 2 sesi berturut-turut -> turun beban ~7,5%.
//  - Libur 7-13 hari -> ~90% beban terakhir. Libur >= 14 hari -> ~80%.

export const DELOAD_FACTOR = 0.925;
export const BREAK_SHORT_DAYS = 7;
export const BREAK_LONG_DAYS = 14;
export const BREAK_SHORT_FACTOR = 0.9;
export const BREAK_LONG_FACTOR = 0.8;
export const MAX_RPE_FOR_PROGRESS = 8;

function clean(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Tampilan berat untuk teks penjelasan. */
function kg(n: number): string {
  return String(clean(n));
}

/**
 * Langkah beban terkecil di tombol +/- dan pembulatan: 1 kg. Barbel dan dumbbell di Fithub Tebet
 * kelipatan 2 kg, tapi cable machine naik per 1 kg, jadi tombolnya dibuat 1 kg buat semua gerakan.
 */
export const WEIGHT_GRID_KG = 1;

/** Langkah pembulatan dan tombol +/-: sekecil kenaikan gerakan itu, tapi nggak lebih besar dari WEIGHT_GRID_KG. */
export function roundingStep(incrementKg: number): number {
  return Math.min(incrementKg, WEIGHT_GRID_KG);
}

export function roundToStep(value: number, step: number): number {
  return clean(Math.round(value / step) * step);
}

/** Selisih hari antara dua tanggal "YYYY-MM-DD". */
export function daysBetween(from: string, to: string): number {
  const a = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10));
  const b = Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

function topWeightSets(sets: WorkingSet[]): { weight: number; sets: WorkingSet[] } {
  const weight = Math.max(...sets.map((s) => s.weightKg));
  return { weight, sets: sets.filter((s) => s.weightKg === weight) };
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function hitTop(sets: WorkingSet[], scheme: Scheme): boolean {
  return (
    sets.length >= scheme.sets &&
    sets.every(
      (s) =>
        s.reps >= scheme.repMax &&
        (s.rpe == null || s.rpe <= MAX_RPE_FOR_PROGRESS),
    )
  );
}

/** Sesi dianggap gagal kalau lebih dari separuh set di bawah batas bawah reps. */
function failedSession(sets: WorkingSet[], scheme: Scheme): boolean {
  const below = sets.filter((s) => s.reps < scheme.repMin).length;
  return below * 2 > sets.length;
}

/** Turunkan beban: hasilnya selalu lebih ringan dari beban awal (kalau masih bisa). */
function lighter(weight: number, factor: number, step: number): number {
  let w = roundToStep(weight * factor, step);
  if (w >= weight) w = weight - step;
  return Math.max(step, clean(w));
}

/**
 * Gerakan bodyweight (hanging leg raise, ab wheel, sit-up): progres lewat reps, bukan beban.
 * Mulai dari berat badan sendiri; kalau semua set sudah di batas atas reps, naikin tantangannya
 * (tempo lambat, tahan 1-2 detik di atas, atau tambah beban kecil) sambil reps tetap di batas atas.
 */
function computeTargetBodyweight(history: ExerciseSession[], scheme: Scheme, today: string, jedaGym?: number | null): Target {
  const sessions = history
    .filter((s) => s.sets.length > 0)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  if (sessions.length === 0) {
    return {
      weightKg: 0,
      reps: scheme.repMin,
      sets: scheme.sets,
      reason: "belum_ada_data",
      note: "Use your bodyweight (0 added). Stop 1-2 reps before your form breaks.",
    };
  }

  const last = sessions[0];
  const minReps = Math.min(...last.sets.map((s) => s.reps));
  const { hari: days, dariGym } = hariLibur(daysBetween(last.date, today), jedaGym);

  if (days >= BREAK_SHORT_DAYS) {
    return {
      weightKg: 0,
      reps: clamp(minReps, scheme.repMin, scheme.repMax),
      sets: scheme.sets,
      reason: days >= BREAK_LONG_DAYS ? "balik_libur_lama" : "balik_libur_sebentar",
      note: `${days} days since ${dariGym ? "your last workout" : "you did this"}. Ease back in at ${clamp(minReps, scheme.repMin, scheme.repMax)} reps.`,
    };
  }

  const semuaDiAtas = last.sets.length >= scheme.sets && last.sets.every((s) => s.reps >= scheme.repMax);
  if (semuaDiAtas) {
    return {
      weightKg: 0,
      reps: scheme.repMax,
      sets: scheme.sets,
      reason: "tahan_beban",
      note: `All sets hit ${scheme.repMax} reps. Make it harder: 3-second lowering, 1-2 second pause at the top, or add a little weight.`,
    };
  }

  const reps = clamp(minReps + 1, scheme.repMin, scheme.repMax);
  return {
    weightKg: 0,
    reps,
    sets: scheme.sets,
    reason: "tambah_rep",
    note: `Aim for ${reps} reps per set (last lowest: ${minReps}).`,
  };
}

/**
 * Hitung target beban dan reps untuk sesi berikutnya.
 * @param history riwayat gerakan ini (working set saja), sesi terbaru dulu
 * @param incrementKg langkah naik beban gerakan ini
 * @param today tanggal hari ini "YYYY-MM-DD" (WIB)
 */
export type OpsiTarget = {
  bodyweight?: boolean;
  /** hari sejak latihan terakhir di gym (gerakan apa pun). Dipakai buat aturan libur; kalau null dipakai jeda gerakan itu saja. */
  jedaGymHari?: number | null;
  /** pilihan beban di mesin (tumpukan pelat); target dibulatkan ke angka yang benar-benar ada */
  tumpukan?: number[] | null;
};

/** Gerakan yang tidak muncul selama ini (walau tetap ke gym) dianggap perlu start lebih ringan. */
export const GERAKAN_LAMA_HARI = 28;

/**
 * Berapa hari "libur" yang menentukan penurunan beban. Program A/B/C membuat tiap gerakan muncul seminggu sekali,
 * jadi jeda gerakan itu sendiri bukan tanda libur. Yang dihitung: jeda latihan di gym, atau gerakan yang sudah
 * lama banget tidak dikerjakan.
 */
function hariLibur(jedaGerakan: number, jedaGym: number | null | undefined): { hari: number; dariGym: boolean } {
  if (jedaGym == null) return { hari: jedaGerakan, dariGym: false };
  if (jedaGym >= BREAK_SHORT_DAYS) return { hari: jedaGym, dariGym: true };
  if (jedaGerakan >= GERAKAN_LAMA_HARI) return { hari: jedaGerakan, dariGym: false };
  return { hari: 0, dariGym: false };
}

export function computeTarget(
  history: ExerciseSession[],
  scheme: Scheme,
  incrementKg: number,
  today: string,
  opts: OpsiTarget = {},
): Target {
  if (opts.bodyweight) return computeTargetBodyweight(history, scheme, today, opts.jedaGymHari);
  const sessions = history
    .filter((s) => s.sets.length > 0)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  if (sessions.length === 0) {
    return {
      weightKg: null,
      reps: scheme.repMin,
      sets: scheme.sets,
      reason: "belum_ada_data",
      note: "No history yet. Pick a weight that leaves 2-3 reps in the tank on the last set.",
    };
  }

  const step = roundingStep(incrementKg);
  const last = sessions[0];
  const top = topWeightSets(last.sets);
  const minReps = Math.min(...top.sets.map((s) => s.reps));
  const { hari: days, dariGym } = hariLibur(daysBetween(last.date, today), opts.jedaGymHari);
  const stack = opts.tumpukan && opts.tumpukan.length > 0 ? opts.tumpukan : null;

  // 1. Habis libur: turunin dulu, naik bertahap setelahnya.
  if (days >= BREAK_SHORT_DAYS) {
    const long = days >= BREAK_LONG_DAYS;
    const factor = long ? BREAK_LONG_FACTOR : BREAK_SHORT_FACTOR;
    let weight = lighter(top.weight, factor, step);
    if (stack) {
      // pelat terdekat dari angka target, tapi tidak lebih berat dari beban terakhir
      weight = Math.min(terdekat(stack, top.weight * factor), top.weight);
    }
    return {
      weightKg: weight,
      reps: clamp(minReps, scheme.repMin, scheme.repMax),
      sets: scheme.sets,
      reason: long ? "balik_libur_lama" : "balik_libur_sebentar",
      note: `${days} days since ${dariGym ? "your last workout" : "you did this"}. Start at about ${Math.round(factor * 100)}% of ${kg(top.weight)} kg${stack ? " (nearest plate on the stack)" : ""}, then build back up.`,
    };
  }

  // 2. Gagal capai batas bawah 2 sesi berturut-turut: turunin beban.
  if (
    sessions.length >= 2 &&
    failedSession(top.sets, scheme) &&
    failedSession(topWeightSets(sessions[1].sets).sets, scheme)
  ) {
    return {
      weightKg: stack ? turunDari(stack, top.weight) : lighter(top.weight, DELOAD_FACTOR, step),
      reps: scheme.repMin,
      sets: scheme.sets,
      reason: "turun_beban",
      note: `2 sessions in a row below ${scheme.repMin} reps at ${kg(top.weight)} kg. Drop the weight, clean up form, then climb again.`,
    };
  }

  // 3. Semua set di batas atas: naik beban.
  if (hitTop(top.sets, scheme)) {
    const naik = stack ? naikDari(stack, top.weight) : clean(top.weight + incrementKg);
    return {
      weightKg: naik,
      reps: scheme.repMin,
      sets: scheme.sets,
      reason: "naik_beban",
      note: `All sets hit ${scheme.repMax} reps at ${kg(top.weight)} kg. Move up to ${kg(naik)} kg${stack ? " (next plate on the stack)" : ""}.`,
    };
  }

  // 4. Belum: beban sama, tambah 1 rep.
  const allAtTopReps = top.sets.every((s) => s.reps >= scheme.repMax);
  const reps = clamp(minReps + 1, scheme.repMin, scheme.repMax);
  const incomplete = top.sets.length < scheme.sets;
  return {
    weightKg: top.weight,
    reps,
    sets: scheme.sets,
    reason: allAtTopReps ? "tahan_beban" : "tambah_rep",
    note: allAtTopReps
      ? incomplete
        ? `Reps are at the top but only ${top.sets.length} of ${scheme.sets} sets. Finish them all at ${kg(top.weight)} kg first.`
        : `Reps are at the top but RPE is still high. Stay at ${kg(top.weight)} kg until it feels lighter.`
      : `Stay at ${kg(top.weight)} kg, aim for ${reps} reps per set (last lowest: ${minReps}).`,
  };
}
