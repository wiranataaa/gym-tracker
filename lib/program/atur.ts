import { namaAlat, namaOtot, namaProgram } from "../label.ts";
import { db, must } from "../supabase.ts";
import { loadExercises } from "../workout/db.ts";
import { siapkanGerakan, type InputGerakan } from "./gerakanBaru.ts";

// Ubah program sendiri: ganti gerakan di menu secara permanen, atau bikin gerakan baru.
// Riwayat lama nggak diubah; target beban gerakan baru dihitung dari riwayat gerakan itu sendiri.

export type ItemProgram = { pdeId: number; position: number; sets: number; repMin: number; repMax: number; exerciseId: number; nama: string; alat: string };
export type HariProgram = { id: number; nama: string; bonus: boolean; items: ItemProgram[] };
export type GerakanPilihan = { id: number; nama: string; otot: string; alat: string };

type Hasil = { ok: true; dari: string; ke: string } | { ok: false; error: string };

export async function daftarProgram(): Promise<HariProgram[]> {
  const [days, rows] = await Promise.all([
    db().from("program_days").select("id,position,name,kind").order("kind", { ascending: false }).order("position"),
    db().from("program_day_exercises").select("id,program_day_id,position,sets,rep_min,rep_max,exercise_id,exercises(name,equipment)").order("position"),
  ]);
  const d = must(days) as { id: number; name: string; kind: string }[];
  const r = must(rows) as unknown as { id: number; program_day_id: number; position: number; sets: number; rep_min: number; rep_max: number; exercise_id: number; exercises: { name: string; equipment: string } }[];
  return d.map((h) => ({
    id: h.id,
    nama: namaProgram(h.name),
    bonus: h.kind === "bonus",
    items: r
      .filter((x) => x.program_day_id === h.id)
      .map((x) => ({ pdeId: x.id, position: x.position, sets: x.sets, repMin: x.rep_min, repMax: x.rep_max, exerciseId: x.exercise_id, nama: x.exercises.name, alat: namaAlat(x.exercises.equipment) })),
  }));
}

/** Semua gerakan aktif, buat daftar pilihan (urut kelompok otot lalu nama). */
export async function semuaGerakan(): Promise<GerakanPilihan[]> {
  return (await loadExercises())
    .map((e) => ({ id: e.id, nama: e.name, otot: namaOtot(e.muscle_group), alat: namaAlat(e.equipment) }))
    .sort((a, b) => a.otot.localeCompare(b.otot) || a.nama.localeCompare(b.nama));
}

async function gantiBaris(baris: { id: number; program_day_id: number; exercise_id: number }, keId: number): Promise<Hasil> {
  const semua = await loadExercises();
  const ke = semua.find((e) => e.id === keId);
  if (!ke) return { ok: false, error: "Exercise not found" };
  if (baris.exercise_id === keId) return { ok: false, error: "That’s already the exercise there" };
  const { data: bentrok } = await db().from("program_day_exercises").select("id").eq("program_day_id", baris.program_day_id).eq("exercise_id", keId).limit(1);
  if (bentrok && bentrok.length > 0) return { ok: false, error: `${ke.name} is already in this workout day` };
  must(await db().from("program_day_exercises").update({ exercise_id: keId }).eq("id", baris.id));
  return { ok: true, dari: semua.find((e) => e.id === baris.exercise_id)?.name ?? "Exercise", ke: ke.name };
}

/** Ganti satu baris program (dari halaman Settings). */
export async function gantiDiProgram(pdeId: number, keId: number): Promise<Hasil> {
  const { data } = await db().from("program_day_exercises").select("id,program_day_id,exercise_id").eq("id", pdeId).maybeSingle();
  if (!data) return { ok: false, error: "That program slot doesn’t exist anymore. Refresh the page." };
  return gantiBaris(data as { id: number; program_day_id: number; exercise_id: number }, keId);
}

/** Ganti gerakan di hari program tertentu (dipakai dari "Swap" saat latihan + centang "permanen"). */
export async function gantiDiHariProgram(dayId: number, dariId: number, keId: number): Promise<Hasil> {
  const { data } = await db().from("program_day_exercises").select("id,program_day_id,exercise_id").eq("program_day_id", dayId).eq("exercise_id", dariId).maybeSingle();
  if (!data) return { ok: false, error: "That exercise isn’t in your program for this day" };
  return gantiBaris(data as { id: number; program_day_id: number; exercise_id: number }, keId);
}

/** Bikin gerakan baru. Mengembalikan id-nya. */
export async function buatGerakan(input: InputGerakan): Promise<{ ok: true; id: number; nama: string } | { ok: false; error: string }> {
  const ada = must(await db().from("exercises").select("name")) as { name: string }[];
  const r = siapkanGerakan(input, ada.map((x) => x.name));
  if (!r.ok) return r;
  const { data, error } = await db().from("exercises").insert(r.baris).select("id,name").single();
  if (error || !data) return { ok: false, error: "Couldn’t save the new exercise. Try again." };
  return { ok: true, id: (data as { id: number }).id, nama: (data as { name: string }).name };
}
