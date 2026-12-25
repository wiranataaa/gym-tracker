import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bulanSampai, geserBulan, hariDalamBulan, hitungSaldo, openingUntukTarget, pengeluaranHarian, progresGoal,
  rataTabunganBulanan, ringkasBulan, ringkasKekayaan, statusBudget, totalPerBulan, totalPerFungsi, uangBebas, type AkunHitung, type TxHitung,
} from "./hitung.ts";

const akun: AkunHitung[] = [
  { id: 1, name: "BCA", kind: "bank", openingIdr: 5_000_000 },
  { id: 2, name: "OCBC", kind: "bank", openingIdr: 1_000_000 },
  { id: 5, name: "GoPay Later", kind: "paylater", openingIdr: 200_000 },
];
const tx = (o: Partial<TxHitung> & Pick<TxHitung, "jenis" | "jumlah" | "akunId">): TxHitung => ({ tanggal: "2026-12-05", keAkunId: null, kategoriId: null, ...o });

test("saldo bank: awal + masuk - keluar", () => {
  const s = hitungSaldo(akun, [tx({ jenis: "income", jumlah: 15_000_000, akunId: 1 }), tx({ jenis: "expense", jumlah: 25_000, akunId: 1 })]);
  assert.equal(s[0].saldo, 5_000_000 + 15_000_000 - 25_000);
  assert.equal(s[1].saldo, 1_000_000);
});

test("transfer memindahkan saldo, total nggak berubah", () => {
  const s = hitungSaldo(akun, [tx({ jenis: "transfer", jumlah: 700_000, akunId: 1, keAkunId: 2 })]);
  assert.equal(s[0].saldo, 4_300_000);
  assert.equal(s[1].saldo, 1_700_000);
  assert.equal(ringkasKekayaan(s).uang, 6_000_000);
});

test("paylater: belanja menaikkan utang, bayar menurunkannya", () => {
  const belanja = hitungSaldo(akun, [tx({ jenis: "expense", jumlah: 300_000, akunId: 5 })]);
  assert.equal(belanja[2].saldo, 500_000);
  assert.equal(belanja[0].saldo, 5_000_000); // bank nggak kepotong sampai bayar
  const bayar = hitungSaldo(akun, [tx({ jenis: "expense", jumlah: 300_000, akunId: 5 }), tx({ jenis: "transfer", jumlah: 500_000, akunId: 1, keAkunId: 5 })]);
  assert.equal(bayar[2].saldo, 0);
  assert.equal(bayar[0].saldo, 4_500_000);
});

test("kekayaan bersih = uang di rekening - utang paylater", () => {
  const k = ringkasKekayaan(hitungSaldo(akun, []));
  assert.deepEqual(k, { uang: 6_000_000, utang: 200_000, bersih: 5_800_000 });
});

test("atur saldo sebenarnya lewat saldo awal", () => {
  const txs = [tx({ jenis: "expense", jumlah: 100_000, akunId: 1 })];
  const baru = openingUntukTarget(akun[0], txs, 3_000_000);
  assert.equal(hitungSaldo([{ ...akun[0], openingIdr: baru }], txs)[0].saldo, 3_000_000);
  const pl = openingUntukTarget(akun[2], [tx({ jenis: "expense", jumlah: 50_000, akunId: 5 })], 400_000);
  assert.equal(hitungSaldo([{ ...akun[2], openingIdr: pl }], [tx({ jenis: "expense", jumlah: 50_000, akunId: 5 })])[0].saldo, 400_000);
});

test("ringkasan bulan: transfer nggak dihitung, bayar paylater nggak dobel", () => {
  const txs = [
    tx({ jenis: "income", jumlah: 15_000_000, akunId: 1, tanggal: "2026-12-01" }),
    tx({ jenis: "expense", jumlah: 300_000, akunId: 5, tanggal: "2026-12-02", kategoriId: 10 }),
    tx({ jenis: "transfer", jumlah: 300_000, akunId: 1, keAkunId: 5, tanggal: "2026-12-10" }),
    tx({ jenis: "expense", jumlah: 100_000, akunId: 1, tanggal: "2026-12-04", kategoriId: 11 }),
    tx({ jenis: "expense", jumlah: 50_000, akunId: 1, tanggal: "2026-11-30", kategoriId: 10 }),
  ];
  const r = ringkasBulan(txs, "2026-12", "2026-12-10");
  assert.equal(r.masuk, 15_000_000);
  assert.equal(r.keluar, 400_000);
  assert.equal(r.sisa, 14_600_000);
  assert.equal(r.persenSisa, 97);
  assert.equal(r.rataPerHari, 40_000);
  assert.equal(r.proyeksiKeluar, 1_240_000);
  assert.deepEqual(r.perKategori.map((k) => [k.kategoriId, k.jumlah, k.persen]), [[10, 300_000, 75], [11, 100_000, 25]]);
  assert.equal(r.hariAdaCatatan, 2);
});

test("bulan lalu: proyeksi null dan rata-rata per hari kalender", () => {
  const r = ringkasBulan([tx({ jenis: "expense", jumlah: 310_000, akunId: 1, tanggal: "2026-10-05" })], "2026-10", "2026-12-10");
  assert.equal(r.proyeksiKeluar, null);
  assert.equal(r.rataPerHari, 10_000);
});

test("bulan dan tanggal", () => {
  assert.equal(hariDalamBulan("2026-02"), 28);
  assert.equal(hariDalamBulan("2028-02"), 29);
  assert.equal(geserBulan("2026-12", 1), "2027-01");
  assert.equal(geserBulan("2026-01", -2), "2025-11");
});

test("pengeluaran harian mengisi hari kosong", () => {
  const d = pengeluaranHarian([tx({ jenis: "expense", jumlah: 20_000, akunId: 1, tanggal: "2026-12-09" })], "2026-12-10", 3);
  assert.deepEqual(d, [{ tanggal: "2026-12-08", jumlah: 0 }, { tanggal: "2026-12-09", jumlah: 20_000 }, { tanggal: "2026-12-10", jumlah: 0 }]);
});

test("status budget", () => {
  assert.equal(statusBudget(500, 1000), "aman");
  assert.equal(statusBudget(800, 1000), "hampir");
  assert.equal(statusBudget(1000, 1000), "hampir");
  assert.equal(statusBudget(1001, 1000), "lewat");
});

test("goal: progres dan setoran per bulan", () => {
  const g = { id: 1, name: "MacBook", targetIdr: 24_000_000, deadline: "2027-06-14", isDone: false, terkumpul: 6_000_000 };
  const p = progresGoal(g, "2026-12-14");
  assert.equal(p.persen, 25);
  assert.equal(p.sisa, 18_000_000);
  assert.equal(p.bulanTersisa, 6);
  assert.equal(p.perBulan, 3_000_000);
  assert.equal(p.tercapai, false);
});

test("goal tanpa deadline, tercapai, dan lewat deadline", () => {
  assert.equal(progresGoal({ id: 1, name: "x", targetIdr: 1000, deadline: null, isDone: false, terkumpul: 200 }, "2026-12-14").perBulan, null);
  assert.equal(progresGoal({ id: 1, name: "x", targetIdr: 1000, deadline: "2027-01-01", isDone: false, terkumpul: 1500 }, "2026-12-14").tercapai, true);
  const telat = progresGoal({ id: 1, name: "x", targetIdr: 1_000_000, deadline: "2026-12-01", isDone: false, terkumpul: 0 }, "2026-12-14");
  assert.equal(telat.terlambat, true);
  assert.equal(telat.perBulan, 1_000_000);
  assert.ok(bulanSampai("2026-12-14", "2027-12-14") > 11.9);
});

test("total per bulan, uang bebas, rata tabungan", () => {
  const goals = [
    { id: 1, name: "A", targetIdr: 12_000_000, deadline: "2027-06-14", isDone: false, terkumpul: 0 },
    { id: 2, name: "B", targetIdr: 5_000_000, deadline: null, isDone: false, terkumpul: 1_000_000 },
    { id: 3, name: "C", targetIdr: 5_000_000, deadline: "2027-01-14", isDone: true, terkumpul: 5_000_000 },
  ];
  assert.equal(totalPerBulan(goals, "2026-12-14"), 2_000_000);
  assert.equal(uangBebas({ uang: 10_000_000, utang: 1_000_000, bersih: 9_000_000 }, goals), 8_000_000);
  const txs = [
    tx({ jenis: "income", jumlah: 15_000_000, akunId: 1, tanggal: "2026-11-01" }),
    tx({ jenis: "expense", jumlah: 9_000_000, akunId: 1, tanggal: "2026-11-10" }),
    tx({ jenis: "income", jumlah: 15_000_000, akunId: 1, tanggal: "2026-10-01" }),
    tx({ jenis: "expense", jumlah: 7_000_000, akunId: 1, tanggal: "2026-10-10" }),
  ];
  assert.equal(rataTabunganBulanan(txs, "2026-12-14"), 7_000_000);
  assert.equal(rataTabunganBulanan([], "2026-12-14"), null);
});

test("saldo per fungsi rekening, paylater nggak dihitung", () => {
  const saldo = hitungSaldo(akun, [tx({ jenis: "transfer", jumlah: 2_000_000, akunId: 1, keAkunId: 2 })]);
  const f = totalPerFungsi(saldo, new Map([[1, "daily" as const], [2, "savings" as const], [5, "daily" as const]]));
  assert.deepEqual(f, { daily: 3_000_000, savings: 3_000_000, emergency: 0, other: 0 });
});

test("progresGoal: persen kecil tetap kelihatan", () => {
  const persen = (terkumpul: number, targetIdr: number) => progresGoal({ id: 1, name: "x", isDone: false, targetIdr, terkumpul, deadline: null }, "2026-12-26").persen;
  assert.equal(persen(500_000, 100_000_000), 0.5);
  assert.equal(persen(500_000, 6_000_000), 8.3);
  assert.equal(persen(2_550_000, 6_000_000), 42);
  assert.equal(persen(0, 100_000_000), 0);
  assert.equal(persen(7_000_000, 6_000_000), 100);
});
