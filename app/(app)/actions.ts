"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { buatKesimpulanSesi } from "@/lib/ai/summary.ts";
import { requireOwner, supabaseAuth } from "@/lib/auth.ts";
import { hariIstirahat, sahPilihan, type PilihanHari } from "@/lib/program/waktu.ts";
import { hapusTidur, mulaiTidur, simpanTidur, ubahMulaiTidur } from "@/lib/tidur/db.ts";
import { jamWIB } from "@/lib/tidur/hitung.ts";
import { todayWIB } from "@/lib/time.ts";
import {
  closeStaleSessions,
  deleteSet,
  finishSession,
  getOpenSession,
  getTodayPlan,
  loadProgram,
  logSets,
  saveCardio,
  savePlan,
  setSkipped,
  startSession,
} from "@/lib/workout/db.ts";
import { ambilCalon, batalkanGanti, lakukanGanti, type Calon } from "@/lib/workout/ganti.ts";
import { buildMenu } from "@/lib/workout/menu.ts";

// Setiap aksi WAJIB cek login dulu: Server Action bisa dipanggil langsung lewat POST.

type Result = { ok: true } | { ok: false; error: string };

function refresh() {
  revalidatePath("/");
}

const idSah = (id: unknown): id is number => Number.isInteger(id) && (id as number) > 0;

/** "Mau tidur": catat jam mulai tidur sekarang, atau jam yang diisi. Jam bangun menyusul. */
export async function mulaiTidurApp(waktu?: { tanggal: string; jam: string }): Promise<Result> {
  await requireOwner();
  const now = new Date();
  const r = await mulaiTidur(String(waktu?.tanggal ?? todayWIB(now)), String(waktu?.jam ?? jamWIB(now.toISOString())));
  if (!r.ok) return r;
  refresh();
  return { ok: true };
}

export async function ubahMulaiTidurApp(id: number, tanggal: string, jam: string): Promise<Result> {
  await requireOwner();
  if (!idSah(id)) return { ok: false, error: "Invalid entry" };
  const r = await ubahMulaiTidur(id, String(tanggal), String(jam));
  if (r.ok) refresh();
  return r;
}

/**
 * Simpan satu tidur lengkap dari app (tanggal dan jam tidur serta bangun). `id` diisi = ubah baris itu,
 * termasuk menutup tidur yang masih jalan ("udah bangun"); null = catatan baru.
 */
export async function simpanTidurApp(input: {
  id: number | null;
  tanggalTidur: string;
  jamTidur: string;
  tanggalBangun: string;
  jamBangun: string;
  kualitas: number | null;
  catatan: string;
}): Promise<Result> {
  await requireOwner();
  if (input.id !== null && !idSah(input.id)) return { ok: false, error: "Invalid entry" };
  const r = await simpanTidur({
    id: input.id,
    tanggalTidur: String(input.tanggalTidur ?? ""),
    tanggalBangun: String(input.tanggalBangun ?? ""),
    jamTidur: String(input.jamTidur ?? ""),
    jamBangun: String(input.jamBangun ?? ""),
    kualitas: input.kualitas == null ? null : Number(input.kualitas),
    catatan: String(input.catatan ?? "").slice(0, 300),
  });
  if (!r.ok) return { ok: false, error: r.error };
  refresh();
  return { ok: true };
}

export async function hapusTidurApp(id: number): Promise<Result> {
  await requireOwner();
  if (!idSah(id)) return { ok: false, error: "Invalid entry" };
  await hapusTidur(id);
  refresh();
  return { ok: true };
}

export async function keluar() {
  await supabaseAuth().then((s) => s.auth.signOut());
  redirect("/login");
}

async function mulaiSesi(today: string) {
  await closeStaleSessions(today);
  const open = await getOpenSession(today);
  if (open) return open;

  const plan = await getTodayPlan(today);
  const mode = plan?.mode ?? "normal";
  const menu = await buildMenu(today, mode);
  if (!menu) throw new Error("No workout program yet");
  const session = await startSession(today, menu.day.id, mode);
  await savePlan(today, { program_day_id: menu.day.id, mode, status: "dikerjakan" });
  return session;
}

export async function mulaiLatihan(): Promise<Result> {
  await requireOwner();
  await mulaiSesi(todayWIB());
  refresh();
  return { ok: true };
}

export async function ubahMode(mode: "normal" | "singkat"): Promise<Result> {
  await requireOwner();
  if (mode !== "normal" && mode !== "singkat") return { ok: false, error: "Invalid mode" };
  const today = todayWIB();
  if (await getOpenSession(today)) return { ok: false, error: "Session already started, the mode can’t change" };
  await savePlan(today, { mode, status: "disarankan" });
  refresh();
  return { ok: true };
}

/** Rencana hari ini: gym pagi, gym malam, atau hari istirahat; null = kosongkan. */
export async function pilihWaktuGym(waktu: PilihanHari | null): Promise<Result> {
  await requireOwner();
  if (waktu !== null && !sahPilihan(waktu)) return { ok: false, error: "Invalid choice" };
  const today = todayWIB();
  const plan = await getTodayPlan(today);
  if (waktu === "istirahat") {
    if (await getOpenSession(today)) return { ok: false, error: "Session already started" };
    await savePlan(today, { plan: { waktu_gym: "istirahat" }, status: "dilewati" });
  } else {
    // Dari hari istirahat balik ke latihan: buka lagi hari ini
    await savePlan(today, { plan: waktu ? { waktu_gym: waktu } : [], ...(hariIstirahat(plan) ? { status: "disarankan" as const } : {}) });
  }
  refresh();
  return { ok: true };
}

export async function skipHariIni(): Promise<Result> {
  await requireOwner();
  const today = todayWIB();
  if (await getOpenSession(today)) return { ok: false, error: "Session already started" };
  await savePlan(today, { status: "dilewati" });
  refresh();
  return { ok: true };
}

export async function batalSkip(): Promise<Result> {
  await requireOwner();
  await savePlan(todayWIB(), { status: "disarankan" });
  refresh();
  return { ok: true };
}

/** Ganti menu hari ini (utama A/B/C atau bonus D/E/F). Nggak bisa kalau sesi sudah jalan. */
export async function pilihMenuHariIni(dayId: number): Promise<Result> {
  await requireOwner();
  if (!Number.isInteger(dayId) || dayId <= 0) return { ok: false, error: "Invalid workout" };
  const today = todayWIB();
  if (await getOpenSession(today)) return { ok: false, error: "Session already started, the workout can’t change" };
  const { days } = await loadProgram();
  if (!days.some((d) => d.id === dayId)) return { ok: false, error: "Workout not found" };
  await savePlan(today, { program_day_id: dayId, status: "disarankan" });
  refresh();
  return { ok: true };
}

/** Lewati sisa set satu gerakan di sesi yang berjalan (atau batalkan). */
export async function lewatiGerakan(exerciseId: number, lewati: boolean): Promise<Result> {
  await requireOwner();
  if (!Number.isInteger(exerciseId) || exerciseId <= 0) return { ok: false, error: "Invalid exercise" };
  const open = await getOpenSession(todayWIB());
  if (!open) return { ok: false, error: "No session in progress" };
  const r = await setSkipped(open.id, exerciseId, !!lewati);
  if (r.ok) refresh();
  return r;
}

/** Pilihan pengganti untuk satu gerakan (alat penuh). */
export async function calonGantiApp(exerciseId: number): Promise<{ ok: true; calon: Calon[] } | { ok: false; error: string }> {
  await requireOwner();
  if (!Number.isInteger(exerciseId) || exerciseId <= 0) return { ok: false, error: "Invalid exercise" };
  return ambilCalon(todayWIB(), exerciseId);
}

export async function gantiGerakanApp(dariId: number, keId: number): Promise<Result> {
  await requireOwner();
  if (![dariId, keId].every((n) => Number.isInteger(n) && n > 0)) return { ok: false, error: "Invalid exercise" };
  const r = await lakukanGanti(todayWIB(), dariId, keId);
  if (!r.ok) return r;
  refresh();
  return { ok: true };
}

export async function batalGantiApp(keId: number): Promise<Result> {
  await requireOwner();
  if (!Number.isInteger(keId) || keId <= 0) return { ok: false, error: "Invalid exercise" };
  const r = await batalkanGanti(todayWIB(), keId);
  if (r.ok) refresh();
  return r;
}

/** Catat menit kardio (jalan di treadmill) di sesi yang sedang berjalan. 0 = kosongkan. */
export async function simpanKardio(menit: number): Promise<Result> {
  await requireOwner();
  if (!Number.isInteger(menit) || menit < 0 || menit > 240) return { ok: false, error: "Those minutes don’t make sense" };
  const open = await getOpenSession(todayWIB());
  if (!open) return { ok: false, error: "No session in progress" };
  await saveCardio(open.id, menit === 0 ? null : menit);
  refresh();
  return { ok: true };
}

export async function simpanSet(input: {
  exerciseId: number;
  weightKg: number;
  reps: number;
  rpe: number | null;
  isWarmup: boolean;
}): Promise<Result> {
  await requireOwner();
  const { exerciseId, weightKg, reps, rpe, isWarmup } = input;
  if (!Number.isInteger(exerciseId) || exerciseId <= 0) return { ok: false, error: "Invalid exercise" };
  if (!(weightKg >= 0 && weightKg <= 500)) return { ok: false, error: "That weight doesn’t make sense" };
  if (!Number.isInteger(reps) || reps < 1 || reps > 100) return { ok: false, error: "Those reps don’t make sense" };
  if (rpe != null && !(rpe >= 1 && rpe <= 10)) return { ok: false, error: "RPE must be 1-10" };

  const session = await mulaiSesi(todayWIB());
  await logSets({ sessionId: session.id, exerciseId, weightKg, reps: [reps], rpe, isWarmup });
  refresh();
  return { ok: true };
}

export async function hapusSet(setId: number): Promise<Result> {
  await requireOwner();
  if (!Number.isInteger(setId) || setId <= 0) return { ok: false, error: "Invalid set" };
  await deleteSet(setId);
  refresh();
  return { ok: true };
}

export async function selesaiLatihan(energy: number): Promise<Result> {
  await requireOwner();
  if (!Number.isInteger(energy) || energy < 1 || energy > 5) return { ok: false, error: "Energy must be 1-5" };
  const open = await getOpenSession(todayWIB());
  if (!open) return { ok: false, error: "No session in progress" };
  // Kesimpulan AI sengaja nggak dibuat otomatis: Nata yang minta setelah makan malam dan suplemen dicatat
  await finishSession(open.id, energy);
  refresh();
  return { ok: true };
}

/** Buat atau perbarui kesimpulan AI untuk satu sesi (dari halaman Today atau History). */
export async function buatKesimpulanApp(sessionId: number): Promise<Result> {
  await requireOwner();
  if (!idSah(sessionId)) return { ok: false, error: "Invalid session" };
  const r = await buatKesimpulanSesi(sessionId);
  if (!r.ok) return r;
  for (const p of ["/", "/riwayat", `/riwayat/${sessionId}`]) revalidatePath(p);
  return { ok: true };
}
