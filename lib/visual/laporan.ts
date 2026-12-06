import { listMeasurements } from "../body/db.ts";
import type { Laporan } from "../report/mingguan.ts";
import { db } from "../supabase.ts";
import { addDays, namaHari } from "../time.ts";
import { susunMinggu, type HariMinggu } from "./hitung.ts";

// Data halaman Weekly reports. Angka laporan diambil dari yang tersimpan saat laporan dikirim;
// grafik harian (kalori, protein, hari latihan) dihitung dari catatan minggu itu.

export type LaporanMinggu = {
  mingguSelesai: string;
  teks: string;
  data: Laporan;
  hari: HariMinggu[];
  /** berat pertama yang pernah dicatat, buat meter progres ke target */
  beratAwal: { kg: number; tanggal: string } | null;
  /** timbangan terakhir sampai akhir minggu itu (cadangan kalau rata-rata 7 hari kosong) */
  beratTerakhir: { kg: number; tanggal: string } | null;
};

/** Tanggal (Minggu) semua laporan yang pernah dibuat, terbaru dulu. Kosong kalau tabelnya belum ada. */
export async function daftarLaporan(): Promise<string[]> {
  const { data, error } = await db().from("weekly_reports").select("week_end").order("week_end", { ascending: false });
  if (error || !data) return [];
  return (data as { week_end: string }[]).map((r) => r.week_end);
}

export async function ambilLaporanMinggu(mingguSelesai: string): Promise<LaporanMinggu | null> {
  const { data, error } = await db().from("weekly_reports").select("week_end,report_text,data").eq("week_end", mingguSelesai).maybeSingle();
  if (error || !data) return null;
  const row = data as { week_end: string; report_text: string; data: Laporan };
  const mulai = row.data?.mingguMulai ?? addDays(mingguSelesai, -6);

  const [makan, sesi, ukur] = await Promise.all([
    db().from("meals").select("meal_date,total_kcal,protein_g").eq("status", "tersimpan").gte("meal_date", mulai).lte("meal_date", mingguSelesai),
    db().from("workout_sessions").select("session_date").eq("status", "selesai").gte("session_date", mulai).lte("session_date", mingguSelesai),
    listMeasurements(),
  ]);
  const hari = susunMinggu(
    mulai,
    ((makan.data ?? []) as { meal_date: string; total_kcal: number; protein_g: number }[]).map((m) => ({ tanggal: m.meal_date, kcal: Number(m.total_kcal), proteinG: Number(m.protein_g) })),
    ((sesi.data ?? []) as { session_date: string }[]).map((s) => s.session_date),
    addDays,
    (d) => namaHari(d).slice(0, 3),
  );
  const pertama = ukur[ukur.length - 1];
  const terakhir = ukur.find((m) => m.date <= mingguSelesai);
  return {
    mingguSelesai: row.week_end,
    teks: row.report_text,
    data: row.data,
    hari,
    beratAwal: pertama ? { kg: pertama.weightKg, tanggal: pertama.date } : null,
    beratTerakhir: terakhir ? { kg: terakhir.weightKg, tanggal: terakhir.date } : null,
  };
}
