import { bacaWaktuGym, hariIstirahat } from "../program/waktu.ts";
import { addDays } from "../time.ts";
import { db, must } from "../supabase.ts";
import { getOpenSession, getSettings, getTodayPlan } from "../workout/db.ts";
import { colekanMalam, colekanPagi, ringkasMinggu, type Colekan, type Minggu } from "./hitung.ts";

export type Konsistensi = {
  minggu: Minggu;
  pagi: Colekan;
  /** teks colekan sore/malam, null kalau nggak perlu */
  malam: string | null;
  /** tanggal hari istirahat yang dipilih sendiri (±6 minggu terakhir) */
  tanggalIstirahat: string[];
};

/** Tanggal yang dipilih jadi hari istirahat (tombol Rest day), ±6 minggu terakhir. */
async function tanggalIstirahat(today: string): Promise<string[]> {
  const { data, error } = await db()
    .from("daily_plans")
    .select("plan_date,status,plan")
    .eq("status", "dilewati")
    .gte("plan_date", addDays(today, -42))
    .lte("plan_date", today);
  if (error || !data) return [];
  return (data as { plan_date: string; status: string; plan: unknown }[]).filter(hariIstirahat).map((r) => r.plan_date);
}

/** Tanggal semua sesi selesai, terbaru dulu (cukup ±6 bulan ke belakang). */
async function tanggalSesiSelesai(limit = 150): Promise<string[]> {
  const rows = must(
    await db().from("workout_sessions").select("session_date").eq("status", "selesai").order("session_date", { ascending: false }).limit(limit),
  ) as { session_date: string }[];
  return rows.map((r) => r.session_date);
}

/**
 * Semua yang dibutuhkan fitur anti-bolos untuk hari ini: titik minggu ini, colekan pagi, colekan malam.
 * Hari ini diabaikan (nggak dicolek) kalau sesi lagi berjalan atau sengaja di-skip lewat tombol "Hari ini skip".
 */
export async function ambilKonsistensi(today: string): Promise<Konsistensi> {
  const [tanggalSelesai, settings, plan, terbuka, istirahat] = await Promise.all([
    tanggalSesiSelesai(),
    getSettings(today),
    getTodayPlan(today),
    getOpenSession(today),
    tanggalIstirahat(today),
  ]);
  const abaikanHariIni = plan?.status === "dilewati" || !!terbuka;
  const hariLatihan = settings.workout_days;

  const minggu = ringkasMinggu({ today, tanggalSelesai, hariLatihan, target: settings.sessions_per_week, tanggalIstirahat: istirahat });
  return {
    minggu,
    pagi: colekanPagi({ today, tanggalSelesai, hariLatihan, abaikanHariIni, tanggalIstirahat: istirahat }),
    malam: colekanMalam({ today, minggu, hariLatihan, abaikanHariIni, waktuGym: bacaWaktuGym(plan?.plan) }),
    tanggalIstirahat: istirahat,
  };
}
