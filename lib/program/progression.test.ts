import { test } from "node:test";
import assert from "node:assert/strict";
import { computeTarget, daysBetween, roundToStep } from "./progression.ts";
import type { ExerciseSession, Scheme } from "./types.ts";

const scheme: Scheme = { sets: 3, repMin: 6, repMax: 10 };
const sets = (weightKg: number, reps: number[], rpe?: number) =>
  reps.map((r) => ({ weightKg, reps: r, rpe: rpe ?? null }));
const session = (date: string, weightKg: number, reps: number[], rpe?: number): ExerciseSession => ({
  date,
  sets: sets(weightKg, reps, rpe),
});

test("belum ada riwayat: beban null, reps di batas bawah", () => {
  const t = computeTarget([], scheme, 2.5, "2026-11-25");
  assert.equal(t.weightKg, null);
  assert.equal(t.reps, 6);
  assert.equal(t.reason, "belum_ada_data");
});

test("semua set di batas atas: naik beban +increment, reps balik ke batas bawah", () => {
  const t = computeTarget([session("2026-11-23", 60, [10, 10, 10])], scheme, 2.5, "2026-11-26");
  assert.equal(t.weightKg, 62.5);
  assert.equal(t.reps, 6);
  assert.equal(t.reason, "naik_beban");
});

test("compound bawah naik +5 kg", () => {
  const t = computeTarget([session("2026-11-23", 100, [8, 8, 8])], { sets: 3, repMin: 6, repMax: 8 }, 5, "2026-11-26");
  assert.equal(t.weightKg, 105);
});

test("belum semua di batas atas: beban sama, target = rep terendah + 1", () => {
  const t = computeTarget([session("2026-11-23", 60, [10, 9, 8])], scheme, 2.5, "2026-11-26");
  assert.equal(t.weightKg, 60);
  assert.equal(t.reps, 9);
  assert.equal(t.reason, "tambah_rep");
});

test("rep di batas atas tapi RPE 9: tahan beban", () => {
  const t = computeTarget([session("2026-11-23", 60, [10, 10, 10], 9)], scheme, 2.5, "2026-11-26");
  assert.equal(t.weightKg, 60);
  assert.equal(t.reps, 10);
  assert.equal(t.reason, "tahan_beban");
});

test("RPE 8 masih boleh naik", () => {
  const t = computeTarget([session("2026-11-23", 60, [10, 10, 10], 8)], scheme, 2.5, "2026-11-26");
  assert.equal(t.reason, "naik_beban");
});

test("set kurang dari rencana (misal mode singkat): belum naik beban", () => {
  const t = computeTarget([session("2026-11-23", 60, [10, 10])], scheme, 2.5, "2026-11-26");
  assert.equal(t.weightKg, 60);
  assert.equal(t.reason, "tahan_beban");
});

test("gagal batas bawah 2 sesi berturut-turut: turun ~7,5% (dibulatkan ke kelipatan 2)", () => {
  const t = computeTarget(
    [session("2026-11-23", 60, [5, 5, 4]), session("2026-11-20", 60, [5, 4, 4])],
    scheme,
    2,
    "2026-11-26",
  );
  assert.equal(t.weightKg, 56);
  assert.equal(t.reps, 6);
  assert.equal(t.reason, "turun_beban");
});

test("gagal cuma 1 sesi: belum turun beban", () => {
  const t = computeTarget(
    [session("2026-11-23", 60, [5, 5, 4]), session("2026-11-20", 60, [8, 8, 7])],
    scheme,
    2.5,
    "2026-11-26",
  );
  assert.equal(t.weightKg, 60);
  assert.equal(t.reps, 6);
  assert.equal(t.reason, "tambah_rep");
});

test("libur 7-13 hari: ±90% beban terakhir (kelipatan 2 kg)", () => {
  const t = computeTarget([session("2026-11-10", 60, [10, 10, 10])], scheme, 2, "2026-11-20");
  assert.equal(t.weightKg, 54);
  assert.equal(t.reason, "balik_libur_sebentar");
});

test("libur >= 14 hari: ±80% beban terakhir (kelipatan 2 kg)", () => {
  const t = computeTarget([session("2026-11-01", 60, [10, 10, 10])], scheme, 2, "2026-11-20");
  assert.equal(t.weightKg, 48);
  assert.equal(t.reason, "balik_libur_lama");
});

test("semua target beban bilangan bulat kg (naik, libur, turun), sesuai tombol 1 kg", () => {
  const naik = computeTarget([session("2026-11-23", 60, [10, 10, 10])], scheme, 2, "2026-11-26");
  const lower = computeTarget([session("2026-11-23", 100, [8, 8, 8])], { sets: 3, repMin: 6, repMax: 8 }, 4, "2026-11-26");
  const libur = computeTarget([session("2026-11-10", 78, [10, 10, 10])], scheme, 2, "2026-11-20");
  const turun = computeTarget(
    [session("2026-11-23", 70, [5, 5, 4]), session("2026-11-20", 70, [5, 4, 4])],
    scheme,
    2,
    "2026-11-26",
  );
  for (const t of [naik, lower, libur, turun]) assert.ok(Number.isInteger(t.weightKg), `bukan bilangan bulat: ${t.weightKg}`);
  assert.equal(naik.weightKg, 62);
  assert.equal(lower.weightKg, 104);
});

test("tepat 7 hari dihitung libur, 6 hari belum", () => {
  const seven = computeTarget([session("2026-11-10", 60, [10, 10, 10])], scheme, 2.5, "2026-11-17");
  const six = computeTarget([session("2026-11-10", 60, [10, 10, 10])], scheme, 2.5, "2026-11-16");
  assert.equal(seven.reason, "balik_libur_sebentar");
  assert.equal(six.reason, "naik_beban");
});

test("dumbbell langkah 2 kg: naik 20 -> 22, libur 20 -> 18", () => {
  const dbScheme: Scheme = { sets: 3, repMin: 8, repMax: 12 };
  const naik = computeTarget([session("2026-11-23", 20, [12, 12, 12])], dbScheme, 2, "2026-11-26");
  assert.equal(naik.weightKg, 22);
  const libur = computeTarget([session("2026-11-10", 20, [12, 12, 12])], dbScheme, 2, "2026-11-20");
  assert.equal(libur.weightKg, 18);
});

test("beban kecil: setelah libur tetap lebih ringan dan nggak jadi 0", () => {
  const t = computeTarget([session("2026-11-10", 2, [15, 15])], { sets: 2, repMin: 12, repMax: 15 }, 2, "2026-11-20");
  assert.ok(t.weightKg != null && t.weightKg > 0);
});

test("riwayat yang urutannya terbalik tetap dibaca benar", () => {
  const t = computeTarget(
    [session("2026-11-10", 50, [10, 10, 10]), session("2026-11-23", 60, [10, 9, 8])],
    scheme,
    2.5,
    "2026-11-26",
  );
  assert.equal(t.weightKg, 60);
  assert.equal(t.reps, 9);
});

test("bodyweight: belum ada data -> beban 0 (bukan null), progres lewat reps", () => {
  const s: Scheme = { sets: 3, repMin: 8, repMax: 15 };
  const bw = { bodyweight: true };
  const awal = computeTarget([], s, 2, "2026-11-26", bw);
  assert.equal(awal.weightKg, 0);
  assert.equal(awal.reps, 8);

  const tambah = computeTarget([session("2026-11-23", 0, [10, 9, 8])], s, 2, "2026-11-26", bw);
  assert.equal(tambah.weightKg, 0);
  assert.equal(tambah.reps, 9);
  assert.equal(tambah.reason, "tambah_rep");

  const atas = computeTarget([session("2026-11-23", 0, [15, 15, 15])], s, 2, "2026-11-26", bw);
  assert.equal(atas.weightKg, 0); // nggak otomatis nambah beban
  assert.equal(atas.reps, 15);
  assert.match(atas.note, /lowering/);
});

test("bodyweight: libur nggak mengubah beban 0", () => {
  const s: Scheme = { sets: 3, repMin: 8, repMax: 15 };
  const t = computeTarget([session("2026-11-01", 0, [12, 12, 12])], s, 2, "2026-11-20", { bodyweight: true });
  assert.equal(t.weightKg, 0);
  assert.equal(t.reason, "balik_libur_lama");
});

test("helper tanggal dan pembulatan", () => {
  assert.equal(daysBetween("2026-11-28", "2026-12-05"), 7);
  assert.equal(daysBetween("2026-12-30", "2027-01-02"), 3);
  assert.equal(roundToStep(54, 2.5), 55);
  assert.equal(roundToStep(18, 2), 18);
});

// ---------- Aturan libur memakai jeda ke gym, bukan jeda gerakan itu ----------

test("gerakan seminggu sekali tapi tetap rutin ke gym: tidak diturunkan 90%", () => {
  // terakhir 7 hari lalu, tapi gym terakhir baru 2 hari lalu
  const t = computeTarget([session("2026-12-11", 51, [12, 11, 10], 8)], { sets: 3, repMin: 8, repMax: 12 }, 2, "2026-12-18", { jedaGymHari: 2 });
  assert.equal(t.weightKg, 51);
  assert.equal(t.reason, "tambah_rep");
});

test("libur beneran dari gym (8 hari): tetap turun ke ±90%", () => {
  const t = computeTarget([session("2026-12-10", 60, [10, 10, 10])], scheme, 2.5, "2026-12-18", { jedaGymHari: 8 });
  assert.equal(t.weightKg, 54);
  assert.equal(t.reason, "balik_libur_sebentar");
  assert.match(t.note, /since your last workout/);
});

test("gerakan yang sudah 4 minggu tidak dikerjakan turun walau rutin ke gym", () => {
  const t = computeTarget([session("2026-11-18", 60, [10, 10, 10])], scheme, 2.5, "2026-12-18", { jedaGymHari: 2 });
  assert.equal(t.reason, "balik_libur_lama");
});

test("tanpa info jeda gym: perilaku lama (jeda gerakan itu)", () => {
  const t = computeTarget([session("2026-12-11", 60, [10, 10, 10])], scheme, 2.5, "2026-12-18");
  assert.equal(t.reason, "balik_libur_sebentar");
});

// ---------- Tumpukan beban mesin ----------

const TUMPUK = [12, 18, 24, 30, 36, 42, 51, 60, 69, 78, 87, 96];

test("mesin bertumpukan: naik beban lompat ke pelat berikutnya (51 -> 60)", () => {
  const t = computeTarget([session("2026-12-11", 51, [12, 12, 12], 8)], { sets: 3, repMin: 8, repMax: 12 }, 2, "2026-12-14", { jedaGymHari: 3, tumpukan: TUMPUK });
  assert.equal(t.weightKg, 60);
  assert.equal(t.reason, "naik_beban");
});

test("mesin bertumpukan: libur 8 hari -> pelat terdekat dari 90% (51 -> 42, bukan 46)", () => {
  const t = computeTarget([session("2026-12-04", 51, [12, 12, 10])], { sets: 3, repMin: 8, repMax: 12 }, 2, "2026-12-12", { jedaGymHari: 8, tumpukan: TUMPUK });
  assert.equal(t.weightKg, 42);
});

test("mesin bertumpukan: gagal 2 sesi turun satu pelat (51 -> 42)", () => {
  const t = computeTarget(
    [session("2026-12-11", 51, [6, 6, 7]), session("2026-12-08", 51, [6, 5, 7])],
    { sets: 3, repMin: 8, repMax: 12 },
    2,
    "2026-12-14",
    { jedaGymHari: 3, tumpukan: TUMPUK },
  );
  assert.equal(t.weightKg, 42);
  assert.equal(t.reason, "turun_beban");
});

test("beban yang sama tetap dipakai apa adanya di mesin bertumpukan", () => {
  const t = computeTarget([session("2026-12-11", 51, [10, 9, 9])], { sets: 3, repMin: 8, repMax: 12 }, 2, "2026-12-14", { jedaGymHari: 3, tumpukan: TUMPUK });
  assert.equal(t.weightKg, 51);
});

test("tumpukanUntuk: hanya cable machine yang beban terakhirnya ada di tumpukan", async () => {
  const { tumpukanUntuk } = await import("./tumpukan.ts");
  assert.ok(tumpukanUntuk("Cable machine", false, 51));
  assert.equal(tumpukanUntuk("Cable machine", false, 45), null); // mesin lain dengan pilihan berbeda
  assert.equal(tumpukanUntuk("Dumbbell", false, 20), null);
  assert.equal(tumpukanUntuk("Cable machine", true, 0), null);
  assert.equal(tumpukanUntuk("Cable machine", false, null), null);
});
