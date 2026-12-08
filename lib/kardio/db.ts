import type { DetailKardio } from "../program/kardioDetail.ts";
import { db } from "../supabase.ts";

// Kardio di luar sesi angkat beban (hari istirahat: jalan di treadmill). Satu catatan per hari.
// Tabel cardio_logs dari SQL 015; kalau belum ada, semua fungsi di sini aman (kosong / gagal halus).

export type KardioBebas = { tanggal: string; menit: number } & DetailKardio;

type Row = { log_date: string; minutes: number; incline_pct: number | null; speed_kmh: number | null };
const ke = (r: Row): KardioBebas => ({
  tanggal: r.log_date,
  menit: r.minutes,
  inclinePct: r.incline_pct == null ? null : Number(r.incline_pct),
  speedKmh: r.speed_kmh == null ? null : Number(r.speed_kmh),
});

export async function ambilKardioBebas(tanggal: string): Promise<KardioBebas | null> {
  const { data, error } = await db().from("cardio_logs").select("log_date,minutes,incline_pct,speed_kmh").eq("log_date", tanggal).maybeSingle();
  if (error || !data) return null;
  return ke(data as Row);
}

export async function daftarKardioBebas(dari: string, sampai: string): Promise<KardioBebas[]> {
  const { data, error } = await db().from("cardio_logs").select("log_date,minutes,incline_pct,speed_kmh").gte("log_date", dari).lte("log_date", sampai).order("log_date");
  if (error || !data) return [];
  return (data as Row[]).map(ke);
}

/** Simpan (atau ganti) kardio hari itu. Menit 0 = hapus. false kalau tabelnya belum ada. */
export async function simpanKardioBebas(tanggal: string, menit: number, d: DetailKardio): Promise<boolean> {
  if (menit === 0) {
    const { error } = await db().from("cardio_logs").delete().eq("log_date", tanggal);
    return !error;
  }
  const { error } = await db()
    .from("cardio_logs")
    .upsert({ log_date: tanggal, minutes: menit, incline_pct: d.inclinePct, speed_kmh: d.speedKmh }, { onConflict: "log_date" });
  return !error;
}
