import { test } from "node:test";
import assert from "node:assert/strict";
import { hitungTabungan, sumberPemasukan, type KatPemasukan } from "./alokasi.ts";
import type { TxHitung } from "./hitung.ts";

const kat: KatPemasukan[] = [
  { id: 1, name: "Salary", icon: "💰", kind: "income" },
  { id: 2, name: "Course sales", icon: "🎓", kind: "income" },
  { id: 3, name: "Other income", icon: "➕", kind: "income" },
];
const inc = (tanggal: string, jumlah: number, kategoriId: number | null): TxHitung => ({ tanggal, jenis: "income", jumlah, akunId: 1, keAkunId: null, kategoriId });

test("pemasukan dirinci per sumber dan hanya yang ada di siklus", () => {
  const txs = [inc("2026-12-25", 15_000_000, 1), inc("2027-01-05", 1_200_000, 2), inc("2027-01-10", 500_000, 3), inc("2027-01-25", 9_000_000, 1)];
  const r = sumberPemasukan(txs, kat, "2026-12", 25, 15_000_000, true);
  assert.deepEqual(r.sumber.map((s) => [s.nama, s.jumlah, s.perkiraan]), [["Salary", 15_000_000, false], ["Course sales", 1_200_000, false], ["Other income", 500_000, false]]);
  assert.equal(r.total, 16_700_000);
  assert.equal(r.perkiraan, 0);
});

test("gaji yang diharapkan hanya menutup kekurangan gaji, bukan pemasukan lain", () => {
  const r = sumberPemasukan([inc("2026-12-28", 500_000, 3)], kat, "2026-12", 25, 15_000_000, true);
  assert.deepEqual(r.sumber.map((s) => [s.nama, s.jumlah, s.perkiraan]), [["Salary", 15_000_000, true], ["Other income", 500_000, false]]);
  assert.equal(r.total, 15_500_000);
  assert.equal(r.tercatat, 500_000);
  const sebagian = sumberPemasukan([inc("2026-12-25", 10_000_000, 1)], kat, "2026-12", 25, 15_000_000, true);
  assert.equal(sebagian.perkiraan, 5_000_000);
  assert.equal(sebagian.total, 15_000_000);
});

test("siklus lampau tidak memakai perkiraan gaji", () => {
  const r = sumberPemasukan([], kat, "2026-11", 25, 15_000_000, false);
  assert.equal(r.total, 0);
  assert.deepEqual(r.sumber, []);
});

const goals = [
  { id: 1, name: "Emergency", icon: "🛟", isDone: false, bulanan: 3_000_000 },
  { id: 2, name: "MacBook", icon: "💻", isDone: false, bulanan: null },
  { id: 3, name: "Old", icon: "✅", isDone: true, bulanan: 1_000_000 },
  { id: 4, name: "Trip", icon: "🏝️", isDone: false, bulanan: null },
];

test("jatah goal = rencana, atau setoran kalau lebih besar; dihitung sekali", () => {
  const entri = [
    { goalId: 1, jumlah: 500_000, tanggal: "2027-01-10" },
    { goalId: 2, jumlah: 700_000, tanggal: "2027-01-12" },
    { goalId: 1, jumlah: 400_000, tanggal: "2026-12-20" }, // siklus sebelumnya
    { goalId: 2, jumlah: -100_000, tanggal: "2027-01-13" }, // tarik tidak dihitung
  ];
  const t = hitungTabungan(goals, entri, "2026-12-25", "2027-01-24", false);
  assert.deepEqual(t.items.map((i) => [i.nama, i.alokasi, i.disetor, i.sisaDisetor]), [["Emergency", 3_000_000, 500_000, 2_500_000], ["MacBook", 700_000, 700_000, 0]]);
  assert.equal(t.totalAlokasi, 3_700_000);
  assert.equal(t.totalDisetor, 1_200_000);
  assert.equal(t.totalSisaDisetor, 2_500_000);
});

test("siklus pertama menampung setoran sebelum tanggal mulainya", () => {
  const entri = [{ goalId: 1, jumlah: 500_000, tanggal: "2026-12-14" }];
  assert.equal(hitungTabungan(goals, entri, "2026-12-25", "2027-01-24", true).items[0].disetor, 500_000);
  assert.equal(hitungTabungan(goals, entri, "2026-12-25", "2027-01-24", false).items[0].disetor, 0);
});

import { sisaPemasukan } from "./alokasi.ts";

test("sisa pemasukan hanya berkurang karena pengeluaran dan setoran goal", () => {
  assert.equal(sisaPemasukan(18_000_000, 0, 0).sisa, 18_000_000);
  assert.equal(sisaPemasukan(18_000_000, 200_000, 500_000).sisa, 17_300_000);
  assert.equal(sisaPemasukan(1_000_000, 1_500_000, 0).sisa, -500_000);
});

test("setoran bersih = setoran dikurangi pemakaian dari goal di siklus itu", () => {
  const entri = [
    { goalId: 1, jumlah: 500_000, tanggal: "2026-12-26" },
    { goalId: 1, jumlah: -300_000, tanggal: "2027-01-28" }, // siklus berikutnya
  ];
  assert.equal(hitungTabungan(goals, entri, "2026-12-25", "2027-01-24", false).totalBersih, 500_000);
  assert.equal(hitungTabungan(goals, entri, "2027-01-25", "2027-02-24", false).totalBersih, -300_000);
});
