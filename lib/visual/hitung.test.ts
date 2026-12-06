import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays } from "../time.ts";
import { bacaVisualKesimpulan, persenDari, teksSelisih, progresTarget, skalaRapi, susunMinggu } from "./hitung.ts";

test("skalaRapi: batas atas dan garis bantu bulat", () => {
  assert.deepEqual(skalaRapi(3320), { atas: 4000, ticks: [0, 1000, 2000, 3000, 4000] });
  assert.deepEqual(skalaRapi(138), { atas: 150, ticks: [0, 50, 100, 150] });
  assert.deepEqual(skalaRapi(0), { atas: 1, ticks: [0, 1] });
});

test("persenDari dan progresTarget", () => {
  assert.equal(persenDari(3320, 2700), 123);
  assert.equal(persenDari(10, 0), 0);
  assert.equal(progresTarget(71.1, 74.05, 75), 76);
  assert.equal(progresTarget(71.1, 70, 75), 0);
  assert.equal(progresTarget(71.1, 76, 75), 100);
});

// Bentuk asli raw_numbers kesimpulan 4 Des 2026 (dipotong)
const RAW = {
  energi_1_sampai_5: 3,
  total_set_kerja: 13,
  total_volume_kg: 3792,
  jam_gym: { mulai: "06:04", selesai: "07:17", durasi_menit: 73 },
  tidur: { durasi_jam: 7.4, target_jam: 7, durasi_teks: "7h 24m", jam_tidur: "22:06", jam_bangun: "05:30" },
  gerakan: [
    { pr: true, nama: "Seated Cable Row", terbaik_kg: 51, terbaik_reps: 12, sesi_lalu_kg: 51, sesi_lalu_reps: 10, perbandingan: "rep_naik" },
    { pr: false, nama: "Decline Sit-Up", terbaik_kg: 0, terbaik_reps: 15, sesi_lalu_kg: null, sesi_lalu_reps: null, perbandingan: "pertama" },
    { nama: "rusak" },
  ],
  volume_per_otot_kg: [{ kg: 1632, otot: "Back", sesi_sebelumnya_kg: 1377 }, { kg: 600, otot: "Kaki", sesi_sebelumnya_kg: null }],
  nutrisi_hari_ini: { kcal: 3320, protein_g: 138, target_kcal: 2700, target_protein_g: 135, jumlah_makan_tercatat: 8 },
  suplemen: [{ nama: "Creatine monohydrate", diminum: 1 }],
};

test("bacaVisualKesimpulan: data lengkap terbaca, baris rusak dibuang, nama otot lama diterjemahkan", () => {
  const v = bacaVisualKesimpulan(RAW)!;
  assert.equal(v.gerakan.length, 2);
  assert.deepEqual(v.gerakan[0], { nama: "Seated Cable Row", kg: 51, reps: 12, laluKg: 51, laluReps: 10, arah: "naik_rep", selisih: "+2 reps", pr: true, bodyweight: false });
  assert.equal(v.gerakan[1].bodyweight, true);
  assert.equal(v.gerakan[1].arah, "pertama");
  assert.deepEqual(v.volume[1], { otot: "Legs", kg: 600, laluKg: null });
  assert.equal(v.nutrisi?.makan, 8);
  assert.equal(v.tidur?.jam, 7.4);
  assert.equal(v.jamGym?.menit, 73);
  assert.equal(v.totalVolumeKg, 3792);
});

test("bacaVisualKesimpulan: kesimpulan lama tanpa tidur/suplemen, atau data kosong", () => {
  const v = bacaVisualKesimpulan({ ...RAW, tidur: null, suplemen: undefined, jam_gym: { mulai: "-" } })!;
  assert.equal(v.tidur, null);
  assert.deepEqual(v.suplemen, []);
  assert.equal(v.jamGym, null);
  assert.equal(bacaVisualKesimpulan(null), null);
  assert.deepEqual(bacaVisualKesimpulan({})?.gerakan, []);
});

test("susunMinggu: 7 hari, makan dijumlah per hari, hari tanpa catatan = null", () => {
  const m = susunMinggu(
    "2026-11-30",
    [
      { tanggal: "2026-11-30", kcal: 2000.4, proteinG: 100 },
      { tanggal: "2026-11-30", kcal: 845, proteinG: 41 },
      { tanggal: "2026-12-02", kcal: 2500, proteinG: 120 },
    ],
    ["2026-11-30", "2026-12-04"],
    addDays,
    (d) => d.slice(8),
  );
  assert.equal(m.length, 7);
  assert.deepEqual(m[0], { tanggal: "2026-11-30", label: "30", kcal: 2845, proteinG: 141, latihan: true });
  assert.equal(m[1].kcal, null);
  assert.equal(m[4].latihan, true);
  assert.equal(m[6].tanggal, "2026-12-06");
});

test("teksSelisih: beban dulu, lalu reps", () => {
  assert.equal(teksSelisih("naik_beban", 36, 13, 14, 11), "+22 kg");
  assert.equal(teksSelisih("turun", 20, 8, 20, 10), "-2 reps");
  assert.equal(teksSelisih("turun", 18, 12, 20, 10), "-2 kg");
  assert.equal(teksSelisih("sama", 20, 10, 20, 10), "same");
  assert.equal(teksSelisih("pertama", 30, 15, null, null), "new");
});
