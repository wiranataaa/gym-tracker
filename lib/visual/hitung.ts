// Data untuk grafik laporan mingguan dan visual kesimpulan AI. Murni kode: semua angka di sini
// diambil dari data yang tersimpan (atau dihitung kode), AI nggak ikut sama sekali.

import { namaOtot } from "../label.ts";

const angka = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null);
const teks = (x: unknown): string | null => (typeof x === "string" && x.trim() ? x : null);
const daftar = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);

/** Skala sumbu yang bulat: 0 sampai batas atas yang rapi, dengan 3-5 garis bantu. */
export function skalaRapi(maks: number): { atas: number; ticks: number[] } {
  if (!(maks > 0)) return { atas: 1, ticks: [0, 1] };
  const kasar = maks / 4;
  const pangkat = 10 ** Math.floor(Math.log10(kasar));
  const langkah = [1, 2, 2.5, 5, 10].map((k) => k * pangkat).find((l) => l >= kasar) ?? 10 * pangkat;
  const atas = Math.ceil(maks / langkah) * langkah;
  const ticks: number[] = [];
  for (let t = 0; t <= atas + langkah / 2; t += langkah) ticks.push(Math.round(t * 100) / 100);
  return { atas, ticks };
}

/** Persen capaian (dibulatkan), aman kalau target 0. */
export const persenDari = (nilai: number, target: number) => (target > 0 ? Math.round((nilai / target) * 100) : 0);

// ---------- Visual kesimpulan AI ----------

export type Arah = "naik_beban" | "naik_rep" | "sama" | "turun" | "pertama";

export type VisualKesimpulan = {
  gerakan: {
    nama: string;
    kg: number;
    reps: number;
    laluKg: number | null;
    laluReps: number | null;
    arah: Arah;
    /** perubahan singkat dibanding sesi lalu, mis. "+2 reps", "+22 kg", "same", "new" */
    selisih: string;
    pr: boolean;
    bodyweight: boolean;
  }[];
  volume: { otot: string; kg: number; laluKg: number | null }[];
  nutrisi: { kcal: number; targetKcal: number; proteinG: number; targetProteinG: number; makan: number } | null;
  tidur: { jam: number; targetJam: number; teks: string; tidur: string; bangun: string } | null;
  suplemen: { nama: string; diminum: number }[];
  jamGym: { mulai: string; selesai: string | null; menit: number | null } | null;
  energi: number | null;
  totalSet: number | null;
  totalVolumeKg: number | null;
};

const bulat = (n: number) => Math.round(n * 100) / 100;
const bertanda = (n: number) => `${n > 0 ? "+" : ""}${bulat(n)}`;

/** "+22 kg" kalau bebannya berubah, selain itu selisih reps; "same" kalau persis sama. */
export function teksSelisih(arah: Arah, kg: number, reps: number, laluKg: number | null, laluReps: number | null): string {
  if (arah === "pertama" || laluKg == null || laluReps == null) return "new";
  if (kg !== laluKg) return `${bertanda(kg - laluKg)} kg`;
  if (reps !== laluReps) return `${bertanda(reps - laluReps)} reps`;
  return "same";
}

const ARAH: Record<string, Arah> = { beban_naik: "naik_beban", rep_naik: "naik_rep", sama: "sama", rep_turun: "turun", lebih_ringan: "turun", pertama: "pertama" };

/**
 * Baca angka yang dipakai kesimpulan (kolom raw_numbers) jadi bentuk siap digambar.
 * Kesimpulan lama (sebelum fitur ini) tetap terbaca; bagian yang nggak ada jadi kosong.
 */
export function bacaVisualKesimpulan(raw: unknown): VisualKesimpulan | null {
  const r = (raw ?? null) as Record<string, unknown> | null;
  if (!r || typeof r !== "object") return null;

  const gerakan = daftar(r.gerakan).flatMap((g) => {
    const x = g as Record<string, unknown>;
    const nama = teks(x?.nama);
    const kg = angka(x?.terbaik_kg);
    const reps = angka(x?.terbaik_reps);
    if (!nama || kg == null || reps == null) return [];
    const laluKg = angka(x.sesi_lalu_kg);
    const laluReps = angka(x.sesi_lalu_reps);
    const arah: Arah = laluKg == null || laluReps == null ? "pertama" : (ARAH[String(x.perbandingan)] ?? "pertama");
    return [{
      nama,
      kg,
      reps,
      laluKg,
      laluReps,
      arah,
      selisih: teksSelisih(arah, kg, reps, laluKg, laluReps),
      pr: x.pr === true,
      bodyweight: kg === 0,
    }];
  });

  const volume = daftar(r.volume_per_otot_kg).flatMap((v) => {
    const x = v as Record<string, unknown>;
    const otot = teks(x?.otot);
    const kg = angka(x?.kg);
    if (!otot || kg == null) return [];
    return [{ otot: namaOtot(otot), kg, laluKg: angka(x.sesi_sebelumnya_kg) }];
  });

  const n = (r.nutrisi_hari_ini ?? null) as Record<string, unknown> | null;
  const nutrisi =
    n && angka(n.kcal) != null && angka(n.target_kcal) != null && angka(n.protein_g) != null && angka(n.target_protein_g) != null
      ? { kcal: n.kcal as number, targetKcal: n.target_kcal as number, proteinG: n.protein_g as number, targetProteinG: n.target_protein_g as number, makan: angka(n.jumlah_makan_tercatat) ?? 0 }
      : null;

  const t = (r.tidur ?? null) as Record<string, unknown> | null;
  const tidur =
    t && angka(t.durasi_jam) != null && angka(t.target_jam) != null
      ? { jam: t.durasi_jam as number, targetJam: t.target_jam as number, teks: teks(t.durasi_teks) ?? `${t.durasi_jam}h`, tidur: teks(t.jam_tidur) ?? "", bangun: teks(t.jam_bangun) ?? "" }
      : null;

  const suplemen = daftar(r.suplemen).flatMap((s) => {
    const x = s as Record<string, unknown>;
    const nama = teks(x?.nama);
    const diminum = angka(x?.diminum);
    return nama && diminum != null ? [{ nama, diminum }] : [];
  });

  const j = (r.jam_gym ?? null) as Record<string, unknown> | null;
  const jamGym = j && teks(j.mulai) && j.mulai !== "-" ? { mulai: j.mulai as string, selesai: teks(j.selesai), menit: angka(j.durasi_menit) } : null;

  return {
    gerakan,
    volume,
    nutrisi,
    tidur,
    suplemen,
    jamGym,
    energi: angka(r.energi_1_sampai_5),
    totalSet: angka(r.total_set_kerja),
    totalVolumeKg: angka(r.total_volume_kg),
  };
}

// ---------- Laporan mingguan ----------

export type HariMinggu = { tanggal: string; label: string; kcal: number | null; proteinG: number | null; latihan: boolean };

/** Tujuh hari Senin-Minggu dengan kalori/protein (null = belum ada catatan makan) dan tanda latihan. */
export function susunMinggu(
  mulai: string,
  makan: { tanggal: string; kcal: number; proteinG: number }[],
  tanggalLatihan: string[],
  geser: (d: string, n: number) => string,
  label: (d: string) => string,
): HariMinggu[] {
  const per = new Map<string, { kcal: number; proteinG: number }>();
  for (const m of makan) {
    const x = per.get(m.tanggal) ?? { kcal: 0, proteinG: 0 };
    per.set(m.tanggal, { kcal: x.kcal + m.kcal, proteinG: x.proteinG + m.proteinG });
  }
  const latihan = new Set(tanggalLatihan);
  return Array.from({ length: 7 }, (_, i) => {
    const tanggal = geser(mulai, i);
    const m = per.get(tanggal);
    return { tanggal, label: label(tanggal), kcal: m ? Math.round(m.kcal) : null, proteinG: m ? Math.round(m.proteinG) : null, latihan: latihan.has(tanggal) };
  });
}

/** Posisi berat sekarang di jalur awal -> target (0-100%), buat meter progres. */
export function progresTarget(awalKg: number, sekarangKg: number, targetKg: number): number {
  const total = targetKg - awalKg;
  if (total === 0) return 100;
  return Math.max(0, Math.min(100, Math.round(((sekarangKg - awalKg) / total) * 100)));
}
