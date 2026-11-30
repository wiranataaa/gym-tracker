import { test } from "node:test";
import assert from "node:assert/strict";
import { formatLaporan, type Laporan } from "./mingguan.ts";

const dasar: Laporan = {
  mingguMulai: "2026-11-30",
  mingguSelesai: "2026-12-06",
  sesi: { selesai: 3, target: 3, skor: 100, streak: 4, singkat: 1 },
  berat: {
    rataSekarang: 71.6,
    rataMingguLalu: 71.3,
    laju: 0.3,
    lajuLalu: 0.1,
    targetKg: 75,
    targetTanggal: "2027-03-10",
    hariLagi: 94,
    butuhPerMinggu: 0.25,
    proyeksiKg: 75.2,
  },
  pr: [{ nama: "Bench Press", e1rm: 82.3, kg: 65, reps: 8 }],
  stagnan: ["Barbell Row"],
  nutrisi: { hariTercatat: 5, rataKcal: 2540, rataProtein: 128, hariProteinTercapai: 2, targetKcal: 2700, targetProtein: 135 },
  kalori: { sebelum: 2700, kcalBaru: 2850, berubah: true, alasan: "Berat naik di bawah 0,2 kg/minggu selama 2 minggu berturut-turut. Target naik 150 kcal." },
  deload: { perlu: true, alasan: ["About 8 weeks of training (20 sessions) since the last deload / start."], aktif: false, sampai: null },
};

test("laporan lengkap memuat semua bagian dengan angka dari data", () => {
  const t = formatLaporan(dasar);
  for (const s of [
    "Weekly report (30 Nov – 6 Dec)",
    "3 of 3 sessions → consistency 100% 🔥",
    "Streak: 4 weeks",
    "1 short-version sessions",
    "7-day average: 71.6 kg (last week 71.3 → +0.3 kg)",
    "Goal 75 kg by 10 Mar 2027: 94 days left, needs ±0.25 kg/week",
    "about 75.2 kg",
    "Bench Press: estimated 1RM 82.3 kg (65 × 8)",
    "Barbell Row",
    "5 days logged · average 2,540 kcal",
    "Protein target hit 2 of 5 days",
    "2,700 → 2,850 kcal",
    "Deload suggested (light week)",
    "About 8 weeks of training",
    "/deload start",
  ]) {
    assert.ok(t.includes(s), `tidak ditemukan: ${s}\n\n${t}`);
  }
});

test("laporan minggu kosong tetap ramah dan nggak error", () => {
  const kosong: Laporan = {
    ...dasar,
    sesi: { selesai: 0, target: 3, skor: 0, streak: 0, singkat: 0 },
    berat: { ...dasar.berat, rataSekarang: null, rataMingguLalu: null, laju: null, lajuLalu: null, hariLagi: null, butuhPerMinggu: null, proyeksiKg: null },
    pr: [],
    stagnan: [],
    nutrisi: { hariTercatat: 0, rataKcal: null, rataProtein: null, hariProteinTercapai: 0, targetKcal: 2700, targetProtein: 135 },
    kalori: { sebelum: 2700, kcalBaru: 2700, berubah: false, alasan: "Data timbangan belum cukup." },
    deload: { perlu: false, alasan: [], aktif: false, sampai: null },
  };
  const t = formatLaporan(kosong);
  assert.ok(t.includes("0 of 3 sessions → consistency 0%"));
  assert.ok(t.includes("No PRs"));
  assert.ok(t.includes("Stays at 2,700 kcal"));
  assert.ok(!t.includes("NaN") && !t.includes("undefined"));
});
