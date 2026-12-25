import { test } from "node:test";
import assert from "node:assert/strict";
import { sisaUntukTabungan, type TotalPos } from "./budget.ts";

const total = (totalBudget: number, tanpaBudget = 0): TotalPos => ({ totalBudget, terpakai: 0, sisa: totalBudget, tanpaBudget, jumlahLewat: 0 });

test("sisa tabungan = pemasukan dikurangi budget", () => {
  assert.equal(sisaUntukTabungan(10_000_000, total(6_000_000), [{ budget: 6_000_000, terpakai: 1_000_000 }]).sisa, 4_000_000);
});

test("belanja di luar budget dan kelebihan per pos ikut mengurangi", () => {
  const r = sisaUntukTabungan(10_000_000, total(6_000_000, 500_000), [
    { budget: 2_000_000, terpakai: 2_300_000 },
    { budget: 4_000_000, terpakai: 1_000_000 },
  ]);
  assert.equal(r.kelebihan, 300_000);
  assert.equal(r.sisa, 3_200_000);
});

test("budget lebih besar dari pemasukan = sisa negatif", () => {
  assert.equal(sisaUntukTabungan(3_000_000, total(4_000_000), []).sisa, -1_000_000);
});

test("yang sudah disisihkan ke goals mengurangi sisa, pemakaian dari goal mengembalikan", () => {
  const r = sisaUntukTabungan(10_000_000, total(6_000_000), [], [{ nama: "Nikah", jumlah: 500_000 }, { nama: "Libur", jumlah: -200_000 }]);
  assert.equal(r.sisa, 3_700_000);
  assert.equal(r.keGoals.length, 2);
});
