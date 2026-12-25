import { test } from "node:test";
import assert from "node:assert/strict";
import { awalMinggu, budgetEfektif, hitungPos, tautanTagihan, type KatPos } from "./budget.ts";
import type { TxHitung } from "./hitung.ts";

const tx = (tanggal: string, kategoriId: number | null, jumlah: number, jenis: TxHitung["jenis"] = "expense"): TxHitung => ({ tanggal, jenis, jumlah, akunId: 1, keAkunId: null, kategoriId });

const kat: KatPos[] = [
  { id: 1, name: "Family support", icon: "👨‍👩‍👦", tetap: true, mingguan: false },
  { id: 3, name: "Daily food", icon: "🍚", tetap: false, mingguan: false },
  { id: 5, name: "Entertainment", icon: "🎬", tetap: false, mingguan: true },
];

test("budget terbawa ke bulan berikutnya sampai diganti", () => {
  const rows = [
    { bulan: "2026-12", kategoriId: 3, jumlah: 2_000_000 },
    { bulan: "2027-02", kategoriId: 3, jumlah: 2_500_000 },
  ];
  assert.equal(budgetEfektif(rows, "2026-12").get(3)?.jumlah, 2_000_000);
  assert.equal(budgetEfektif(rows, "2027-01").get(3)?.jumlah, 2_000_000);
  assert.equal(budgetEfektif(rows, "2027-01").get(3)?.dariBulan, "2026-12");
  assert.equal(budgetEfektif(rows, "2027-03").get(3)?.jumlah, 2_500_000);
  assert.equal(budgetEfektif(rows, "2026-11").get(3), undefined);
});

test("angka 0 menghentikan budget mulai bulan itu", () => {
  const rows = [
    { bulan: "2026-12", kategoriId: 5, jumlah: 800_000 },
    { bulan: "2027-01", kategoriId: 5, jumlah: 0 },
  ];
  assert.equal(budgetEfektif(rows, "2026-12").has(5), true);
  assert.equal(budgetEfektif(rows, "2027-01").has(5), false);
});

test("awal minggu = Senin", () => {
  assert.equal(awalMinggu("2026-12-14"), "2026-12-14"); // Senin
  assert.equal(awalMinggu("2026-12-20"), "2026-12-14"); // Minggu
  assert.equal(awalMinggu("2026-12-16"), "2026-12-14");
});

test("sisa, persen, per hari, dan status", () => {
  const budget = budgetEfektif([{ bulan: "2026-12", kategoriId: 3, jumlah: 2_000_000 }], "2026-12");
  const txs = [tx("2026-12-02", 3, 600_000), tx("2026-12-10", 3, 400_000), tx("2026-12-11", 5, 50_000)];
  const { pos, total } = hitungPos(kat, budget, txs, "2026-12", "2026-12-16");
  const f = pos[0];
  assert.deepEqual([f.terpakai, f.sisa, f.persen, f.status], [1_000_000, 1_000_000, 50, "aman"]);
  assert.equal(f.perHari, Math.floor(1_000_000 / 16)); // 16 hari tersisa (16..31)
  assert.equal(f.cepat, false);
  assert.deepEqual([total.totalBudget, total.terpakai, total.sisa, total.tanpaBudget], [2_000_000, 1_000_000, 1_000_000, 50_000]);
});

test("lewat budget dan lebih cepat dari irama", () => {
  const budget = budgetEfektif([{ bulan: "2026-12", kategoriId: 3, jumlah: 1_000_000 }], "2026-12");
  const hampir = hitungPos(kat, budget, [tx("2026-12-05", 3, 900_000)], "2026-12", "2026-12-10").pos[0];
  assert.equal(hampir.status, "hampir");
  assert.equal(hampir.cepat, true);
  const lewat = hitungPos(kat, budget, [tx("2026-12-05", 3, 1_200_000)], "2026-12", "2026-12-10");
  assert.deepEqual([lewat.pos[0].status, lewat.pos[0].sisa, lewat.pos[0].perHari, lewat.total.jumlahLewat], ["lewat", -200_000, null, 1]);
});

test("pos tetap: lunas atau belum, tidak pernah 'hampir'", () => {
  const budget = budgetEfektif([{ bulan: "2026-12", kategoriId: 1, jumlah: 1_500_000 }], "2026-12");
  const belum = hitungPos(kat, budget, [], "2026-12", "2026-12-10").pos[0];
  assert.deepEqual([belum.lunas, belum.status, belum.perHari], [false, "aman", null]);
  const sudah = hitungPos(kat, budget, [tx("2026-12-03", 1, 1_500_000)], "2026-12", "2026-12-10").pos[0];
  assert.deepEqual([sudah.lunas, sudah.status], [true, "aman"]);
});

test("pos mingguan: jatah minggu ini dari budget bulanan", () => {
  const budget = budgetEfektif([{ bulan: "2026-12", kategoriId: 5, jumlah: 930_000 }], "2026-12");
  // 930.000 * 7 / 31 = 210.000
  const txs = [tx("2026-12-13", 5, 100_000), tx("2026-12-15", 5, 60_000), tx("2026-12-17", 5, 40_000)];
  const m = hitungPos(kat, budget, txs, "2026-12", "2026-12-17").pos[0].minggu!;
  assert.deepEqual([m.dari, m.sampai, m.budget, m.terpakai, m.sisa], ["2026-12-14", "2026-12-20", 210_000, 100_000, 110_000]);
});

test("bulan lalu: tanpa per hari dan tanpa minggu", () => {
  const budget = budgetEfektif([{ bulan: "2026-11", kategoriId: 5, jumlah: 800_000 }], "2026-11");
  const p = hitungPos(kat, budget, [tx("2026-11-05", 5, 100_000)], "2026-11", "2026-12-17").pos[0];
  assert.deepEqual([p.perHari, p.minggu, p.cepat], [null, null, false]);
});

test("tautanTagihan: pos bernama sama dengan paylater ditautkan", () => {
  const akun = [
    { id: 1, name: "BCA", kind: "bank" },
    { id: 6, name: "ShopeePayLater", kind: "paylater", aliases: ["spaylater"] },
    { id: 5, name: "GoPay Later", kind: "paylater" },
  ];
  const t = tautanTagihan(
    [
      { id: 35, name: "Shopee Paylater" },
      { id: 33, name: "Gopay Later bill" },
      { id: 39, name: "Spinjam" },
      { id: 8, name: "Shopping" },
      { id: 40, name: "BCA" },
    ],
    akun,
  );
  assert.deepEqual([...t].sort(), [[33, 5], [35, 6]]);
});

test("hitungPos: bayar tagihan paylater menandai pos-nya terbayar, hanya di siklus itu", () => {
  const kat = [{ id: 35, name: "Shopee Paylater", icon: "", tetap: true, mingguan: false }];
  const budget = new Map([[35, { jumlah: 154_113, dariBulan: "2026-12" }]]);
  const bayar = (tanggal: string, jumlah: number, ke: number) => ({ tanggal, jenis: "transfer" as const, jumlah, akunId: 1, keAkunId: ke, kategoriId: null });
  const tautan = new Map([[35, 6]]);
  const lunas = hitungPos(kat, budget, [bayar("2026-12-25", 154_113, 6)], "2026-12", "2026-12-25", 25, tautan);
  assert.equal(lunas.pos[0].lunas, true);
  assert.equal(lunas.pos[0].terpakai, 154_113);
  assert.equal(lunas.total.tanpaBudget, 0);
  // transfer ke akun lain, di siklus sebelumnya, atau tanpa tautan tidak dihitung
  for (const [tx, peta] of [[bayar("2026-12-25", 154_113, 5), tautan], [bayar("2026-12-24", 154_113, 6), tautan], [bayar("2026-12-25", 154_113, 6), new Map()]] as const) {
    assert.equal(hitungPos(kat, budget, [tx], "2026-12", "2026-12-25", 25, peta).pos[0].terpakai, 0);
  }
});
