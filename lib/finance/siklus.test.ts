import { test } from "node:test";
import assert from "node:assert/strict";
import { akhirSiklus, awalSiklus, bulanDari, hariKe, hariSiklus, labelSiklus, ringkasBulan, type TxHitung } from "./hitung.ts";
import { hitungPos } from "./budget.ts";
import { periodeRingkasan, susunDataRingkasan } from "./ringkasan.ts";

test("siklus tanggal 25: nama siklus = bulan tempat ia dimulai", () => {
  assert.equal(bulanDari("2026-12-25", 25), "2026-12");
  assert.equal(bulanDari("2026-12-31", 25), "2026-12");
  assert.equal(bulanDari("2027-01-24", 25), "2026-12");
  assert.equal(bulanDari("2027-01-25", 25), "2027-01");
  assert.equal(bulanDari("2026-12-24", 25), "2026-11");
  assert.equal(bulanDari("2026-12-24"), "2026-12"); // default = kalender
});

test("awal, akhir, jumlah hari, hari ke-n, dan label siklus", () => {
  assert.equal(awalSiklus("2026-12", 25), "2026-12-25");
  assert.equal(akhirSiklus("2026-12", 25), "2027-01-24");
  assert.equal(hariSiklus("2026-12", 25), 31);
  assert.equal(hariSiklus("2027-01", 25), 31); // 25 Jan - 24 Feb
  assert.equal(hariSiklus("2027-02", 25), 28); // 25 Feb - 24 Mar
  assert.equal(hariKe("2026-12", "2026-12-25", 25), 1);
  assert.equal(hariKe("2026-12", "2027-01-24", 25), 31);
  assert.equal(hariKe("2026-12", "2026-12-20", 25), 0); // belum mulai
  assert.equal(labelSiklus("2026-12", 25), "25 Dec – 24 Jan 2027");
  assert.equal(labelSiklus("2026-12"), "December 2026");
  assert.equal(akhirSiklus("2026-12"), "2026-12-31");
});

const tx = (tanggal: string, jenis: TxHitung["jenis"], jumlah: number, kategoriId: number | null = null): TxHitung => ({ tanggal, jenis, jumlah, akunId: 1, keAkunId: null, kategoriId });

test("gaji tgl 25 dan belanja sampai 24 berikutnya masuk satu siklus", () => {
  const txs = [tx("2026-12-25", "income", 15_000_000), tx("2026-12-30", "expense", 100_000, 3), tx("2027-01-10", "expense", 200_000, 3), tx("2027-01-25", "expense", 50_000, 3)];
  const r = ringkasBulan(txs, "2026-12", "2027-01-12", 25);
  assert.deepEqual([r.masuk, r.keluar, r.sisa], [15_000_000, 300_000, 14_700_000]);
  assert.equal(r.rataPerHari, Math.round(300_000 / 19)); // hari ke-19 dari siklus
  const baru = ringkasBulan(txs, "2027-01", "2027-01-26", 25);
  assert.deepEqual([baru.masuk, baru.keluar], [0, 50_000]);
});

test("budget: sisa per hari dihitung dari sisa hari di siklus, bukan di bulan kalender", () => {
  const budget = new Map([[3, { jumlah: 3_100_000, dariBulan: "2026-12" }]]);
  const txs = [tx("2026-12-26", "expense", 100_000, 3)];
  const { pos } = hitungPos([{ id: 3, name: "Food", icon: "🍚", tetap: false, mingguan: false }], budget, txs, "2026-12", "2027-01-10", 25);
  // 31 hari di siklus, hari ke-17 -> sisa hari = 31 - 17 + 1 = 15; sisa uang 3.0jt -> 200rb/hari
  assert.equal(pos[0].sisa, 3_000_000);
  assert.equal(pos[0].perHari, 200_000);
});

test("ringkasan AI bulanan mengikuti siklus", () => {
  const p = periodeRingkasan("month", "2026-12", "2027-01-10", 25)!;
  assert.deepEqual([p.dari, p.sampai, p.hariTotal, p.hariBerjalan, p.selesai], ["2026-12-25", "2027-01-24", 31, 17, false]);
  assert.equal(p.sebelumDari, "2026-11-25");
  assert.equal(p.sebelumSampai, "2026-12-24");
  assert.equal(periodeRingkasan("month", "2027-01", "2027-01-10", 25), null); // siklus Jan belum mulai
  const d = susunDataRingkasan({ periode: p, today: "2027-01-10", kategori: [], txs: [], budgetRows: [], paylaterIds: new Set(), setoranGoal: [], mulai: 25 });
  assert.equal(d.period.days_left_in_month, 15);
});
