import { namaAlat, namaOtot } from "../label.ts";
import { gantiDiHariProgram, type GerakanPilihan } from "../program/atur.ts";
import { batalGanti, calonPengganti, tambahGanti } from "../program/ganti.ts";
import { hitungSet } from "../program/lewati.ts";
import { getHistory, getOpenSession, hariSejakGym, getSessionSets, getSwaps, loadExercises, saveSwaps, setSkipped, type ExerciseRow, type SessionRow } from "./db.ts";
import { buildMenu, targetGerakan, targetLine, tumpukanGerakan, type PlannedExercise } from "./menu.ts";

// Ganti gerakan di sesi yang sedang berjalan. Dipakai bersama oleh app dan bot.

export type Calon = { id: number; name: string; alat: string; target: string };

type Konteks = { sesi: SessionRow; item: PlannedExercise; sudah: number; items: PlannedExercise[] };

async function konteks(today: string, dariId: number): Promise<{ ok: true; k: Konteks } | { ok: false; error: string }> {
  const sesi = await getOpenSession(today);
  if (!sesi) return { ok: false, error: "Start a workout first, then you can swap exercises." };
  const menu = await buildMenu(today, sesi.mode, sesi.program_day_id);
  const item = menu?.items.find((p) => p.exercise.id === dariId);
  if (!menu || !item) return { ok: false, error: "That exercise isn’t in this workout." };
  const sets = await getSessionSets(sesi.id);
  const sudah = hitungSet(sets.filter((s) => !s.is_warmup).map((s) => s.exercise_id)).get(dariId) ?? 0;
  if (sudah >= item.sets) return { ok: false, error: "All sets are done, no need to swap." };
  return { ok: true, k: { sesi, item, sudah, items: menu.items } };
}

async function daftarCalon(today: string, k: Konteks): Promise<Calon[]> {
  const pilihan = calonPengganti(
    k.item.exercise,
    await loadExercises(),
    k.items.map((p) => p.exercise.id),
  );
  return calonDari(today, k, pilihan);
}

/** Bentuk Calon (dengan target beban dari riwayat gerakan itu) untuk daftar gerakan apa pun. */
async function calonDari(today: string, k: Konteks, pilihan: ExerciseRow[]): Promise<Calon[]> {
  if (pilihan.length === 0) return [];
  const riwayat = await getHistory(
    pilihan.map((e) => e.id),
    today,
  );
  const jedaGym = await hariSejakGym(today);
  const skema = { sets: k.item.sets - k.sudah, repMin: k.item.repMin, repMax: k.item.repMax };
  return pilihan.map((e) => ({
    id: e.id,
    name: e.name,
    alat: namaAlat(e.equipment),
    target: targetLine({ ...k.item, ...skema, exercise: e, tumpukan: tumpukanGerakan(riwayat.get(e.id) ?? [], e), target: targetGerakan(riwayat.get(e.id) ?? [], skema, e, today, jedaGym) }),
  }));
}

/** Pilihan pengganti untuk satu gerakan, lengkap dengan target beban dari riwayat gerakan pengganti. */
export async function ambilCalon(today: string, dariId: number): Promise<{ ok: true; nama: string; calon: Calon[] } | { ok: false; error: string }> {
  const r = await konteks(today, dariId);
  if (!r.ok) return r;
  return { ok: true, nama: r.k.item.exercise.name, calon: await daftarCalon(today, r.k) };
}

/** Semua gerakan lain (bukan cuma saran), buat dipilih bebas. Yang sudah ada di sesi ini nggak ditawarkan. */
export async function semuaCalon(today: string, dariId: number): Promise<{ ok: true; gerakan: GerakanPilihan[] } | { ok: false; error: string }> {
  const r = await konteks(today, dariId);
  if (!r.ok) return r;
  const diMenu = new Set(r.k.items.map((p) => p.exercise.id));
  const gerakan = (await loadExercises())
    .filter((e) => !diMenu.has(e.id))
    .map((e) => ({ id: e.id, nama: e.name, otot: namaOtot(e.muscle_group), alat: namaAlat(e.equipment) }))
    .sort((a, b) => a.otot.localeCompare(b.otot) || a.nama.localeCompare(b.nama));
  return { ok: true, gerakan };
}

/**
 * Ganti gerakan di sesi ini. Boleh ke gerakan apa pun yang belum ada di sesi.
 * `permanen`: sekalian ubah programnya (hanya kalau gerakan asal belum ada set hari ini).
 */
export async function lakukanGanti(
  today: string,
  dariId: number,
  keId: number,
  permanen = false,
): Promise<{ ok: true; dari: string; ke: Calon; permanen: boolean } | { ok: false; error: string }> {
  const r = await konteks(today, dariId);
  if (!r.ok) return r;
  if (r.k.items.some((p) => p.exercise.id === keId)) return { ok: false, error: "That exercise is already in this workout." };
  const ex = (await loadExercises()).find((e) => e.id === keId);
  if (!ex) return { ok: false, error: "Exercise not found." };
  const [ke] = await calonDari(today, r.k, [ex]);
  const lama = await getSwaps(r.k.sesi.id);

  if (permanen) {
    if (r.k.sudah > 0) return { ok: false, error: "You already did sets of this today. Swap it for this session, then change your program in Settings." };
    if (r.k.sesi.program_day_id == null) return { ok: false, error: "This session isn’t tied to a program day." };
    // Kalau yang diganti itu sendiri pengganti (A→B, lalu B→C permanen), yang diubah di program adalah A
    const asal = lama.find((g) => g.ke === dariId)?.dari ?? dariId;
    if (asal !== dariId && (await getSessionSets(r.k.sesi.id)).some((x) => x.exercise_id === asal && !x.is_warmup)) {
      return { ok: false, error: "You already did sets of the original exercise today. Swap for this session, then change your program in Settings." };
    }
    const p = await gantiDiHariProgram(r.k.sesi.program_day_id, asal, keId);
    if (!p.ok) return p;
    const simpan = await saveSwaps(r.k.sesi.id, lama.filter((g) => g.ke !== dariId));
    if (!simpan.ok) return simpan;
  } else {
    const simpan = await saveSwaps(r.k.sesi.id, tambahGanti(lama, dariId, keId, r.k.sudah));
    if (!simpan.ok) return simpan;
  }
  // Status "dilewati" lama nggak berlaku lagi untuk gerakan yang diganti atau penggantinya
  await setSkipped(r.k.sesi.id, dariId, false);
  await setSkipped(r.k.sesi.id, keId, false);
  return { ok: true, dari: r.k.item.exercise.name, ke, permanen };
}

/** Balikin ke gerakan asal. Hanya kalau penggantinya belum ada set. */
export async function batalkanGanti(today: string, keId: number): Promise<{ ok: true } | { ok: false; error: string }> {
  const sesi = await getOpenSession(today);
  if (!sesi) return { ok: false, error: "The session is already closed." };
  const daftar = await getSwaps(sesi.id);
  if (!daftar.some((g) => g.ke === keId)) return { ok: false, error: "That exercise isn’t a swap." };
  const sets = await getSessionSets(sesi.id);
  if (sets.some((s) => s.exercise_id === keId && !s.is_warmup)) {
    return { ok: false, error: "The swapped exercise already has sets. If that’s a mistake, delete them first." };
  }
  return saveSwaps(sesi.id, batalGanti(daftar, keId));
}
