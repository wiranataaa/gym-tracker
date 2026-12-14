import { test } from "node:test";
import assert from "node:assert/strict";
import { periodeRingkasan, susunDataRingkasan, type KatRingkas, type TxRingkas } from "./ringkasan.ts";
import { ringkasanCadangan, rapikanRupiah } from "../ai/ringkasUang.ts";
import { angkaTidakDikenal } from "../ai/validasi.ts";

const kat: KatRingkas[] = [
  { id: 1, name: "Family support", icon: "x", tetap: true, mingguan: false },
  { id: 3, name: "Daily food", icon: "x", tetap: false, mingguan: false },
  { id: 5, name: "Entertainment", icon: "x", tetap: false, mingguan: true },
];
const tx = (tanggal: string, kategoriId: number | null, jumlah: number, catatan = "", akunId = 1, jenis: TxRingkas["jenis"] = "expense"): TxRingkas => ({ tanggal, jenis, jumlah, akunId, keAkunId: null, kategoriId, catatan });
const budgetRows = [
  { bulan: "2026-12", kategoriId: 1, jumlah: 1_500_000 },
  { bulan: "2026-12", kategoriId: 3, jumlah: 2_000_000 },
  { bulan: "2026-12", kategoriId: 5, jumlah: 930_000 },
];

test("periode minggu dan bulan", () => {
  const w = periodeRingkasan("week", "2026-12-14", "2026-12-16")!;
  assert.deepEqual([w.dari, w.sampai, w.selesai, w.hariBerjalan, w.sebelumDari, w.sebelumSampai], ["2026-12-14", "2026-12-20", false, 3, "2026-12-07", "2026-12-13"]);
  const m = periodeRingkasan("month", "2026-11", "2026-12-16")!;
  assert.deepEqual([m.dari, m.sampai, m.selesai, m.hariBerjalan, m.hariTotal, m.label], ["2026-11-01", "2026-11-30", true, 30, 30, "November 2026"]);
  assert.equal(periodeRingkasan("week", "2026-12-21", "2026-12-16"), null);
  assert.equal(periodeRingkasan("month", "2027-01", "2026-12-16"), null);
  assert.equal(periodeRingkasan("month", "bukan", "2026-12-16"), null);
});

test("data ringkasan minggu: angka dari kode", () => {
  const txs = [
    tx("2026-12-03", 3, 400_000, "warteg"),
    tx("2026-12-08", 5, 70_000, "kopi"),
    tx("2026-12-15", 3, 300_000, "makan"),
    tx("2026-12-16", 5, 120_000, "date", 5),
    tx("2026-12-01", null, 15_000_000, "gaji", 1, "income"),
  ];
  const d = susunDataRingkasan({ periode: periodeRingkasan("week", "2026-12-14", "2026-12-17")!, today: "2026-12-17", kategori: kat, txs, budgetRows, paylaterIds: new Set([5]), setoranGoal: [{ tanggal: "2026-12-15", jumlah: 500_000 }] });
  assert.equal(d.totals.spent, 420_000);
  assert.equal(d.totals.spent_previous_period, 70_000);
  assert.equal(d.totals.spent_on_paylater, 120_000);
  assert.equal(d.totals.set_aside_for_goals, 500_000);
  assert.equal(d.totals.income, 0);
  assert.equal(d.period.days_left_in_month, 15);
  const fun = d.pos.find((p) => p.name === "Entertainment")!;
  assert.deepEqual([fun.week_budget, fun.week_spent, fun.week_left, fun.month_spent, fun.status], [210_000, 120_000, 90_000, 190_000, "ok"]);
  const fam = d.pos.find((p) => p.name === "Family support")!;
  assert.deepEqual([fam.paid_in_full, fam.status], [false, "ok"]);
  assert.equal(d.biggest[0].amount, 300_000);
});

test("cadangan tanpa AI menyebut pos yang lewat", () => {
  const txs = [tx("2026-12-05", 3, 2_300_000, "makan")];
  const d = susunDataRingkasan({ periode: periodeRingkasan("month", "2026-12", "2026-12-20")!, today: "2026-12-20", kategori: kat, txs, budgetRows, paylaterIds: new Set(), setoranGoal: [] });
  const c = ringkasanCadangan(d);
  assert.match(c.perhatikan.join(" "), /Daily food is over budget/);
  assert.match(c.perhatikan.join(" "), /Family support isn't paid in full/);
});

test("penjaga angka: menolak angka karangan, menerima angka data", () => {
  const txs = [tx("2026-12-05", 3, 1_250_000, "makan")];
  const d = susunDataRingkasan({ periode: periodeRingkasan("month", "2026-12", "2026-12-20")!, today: "2026-12-20", kategori: kat, txs, budgetRows, paylaterIds: new Set(), setoranGoal: [] });
  assert.deepEqual(angkaTidakDikenal("Daily food: Rp 1,250,000 of Rp 2,000,000 (63%).", d), []);
  assert.deepEqual(angkaTidakDikenal("You wasted Rp 777,000 on food.", d), [777000]);
});

test("rapikanRupiah mengubah format Inggris ke format rupiah app", () => {
  assert.equal(rapikanRupiah("Spent Rp 1,250,000 and Rp 90,000, not 12 items"), "Spent Rp 1.250.000 and Rp 90.000, not 12 items");
});
