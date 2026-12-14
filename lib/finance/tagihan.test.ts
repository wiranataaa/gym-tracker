import { test } from "node:test";
import assert from "node:assert/strict";
import { hitungTagihan, jatuhTempoBerikut } from "./tagihan.ts";
import type { SaldoAkun } from "./hitung.ts";

test("jatuh tempo berikutnya: bulan ini kalau belum lewat, kalau sudah lewat bulan depan", () => {
  assert.equal(jatuhTempoBerikut(30, "2026-12-14"), "2026-12-30");
  assert.equal(jatuhTempoBerikut(30, "2026-12-30"), "2026-12-30"); // hari H masih dihitung
  assert.equal(jatuhTempoBerikut(30, "2026-12-31"), "2027-01-30");
  assert.equal(jatuhTempoBerikut(30, "2027-01-30"), "2027-01-30");
});

test("tanggal 29-31 di bulan pendek jatuh di hari terakhir bulan itu", () => {
  assert.equal(jatuhTempoBerikut(30, "2027-02-10"), "2027-02-28");
  assert.equal(jatuhTempoBerikut(31, "2027-04-10"), "2027-04-30");
  assert.equal(jatuhTempoBerikut(31, "2027-02-01"), "2027-02-28");
  assert.equal(jatuhTempoBerikut(31, "2028-02-10"), "2028-02-29");
});

const saldo: SaldoAkun[] = [
  { id: 1, name: "BCA", kind: "bank", saldo: 5_000_000 },
  { id: 5, name: "GoPay Later", kind: "paylater", saldo: 300_000 },
  { id: 6, name: "ShopeePayLater", kind: "paylater", saldo: 450_000 },
  { id: 7, name: "TikTok PayLater", kind: "paylater", saldo: 0 },
  { id: 8, name: "Traveloka Paylater", kind: "paylater", saldo: 1_200_000 },
  { id: 9, name: "Kredivo", kind: "paylater", saldo: 80_000 },
];
const due = new Map<number, number | null>([[5, 30], [6, 30], [7, 30], [8, 25], [9, null]]);

test("tagihan dikelompokkan per tanggal, yang nol dilewati, tanpa tanggal dipisah", () => {
  const r = hitungTagihan(saldo, due, "2026-12-14");
  assert.deepEqual(r.grup.map((g) => [g.jatuhTempo, g.hariLagi, g.total]), [["2026-12-25", 11, 1_200_000], ["2026-12-30", 16, 750_000]]);
  assert.deepEqual(r.grup[1].item.map((i) => i.nama), ["GoPay Later", "ShopeePayLater"]);
  assert.deepEqual(r.tanpaTanggal.map((t) => [t.nama, t.jumlah]), [["Kredivo", 80_000]]);
  assert.equal(r.total, 2_030_000);
});

test("setelah dibayar penuh, belanja baru masuk tagihan bulan depan", () => {
  // tanggal 30 Des sudah dibayar -> saldo 0; belanja 31 Des Rp 100rb
  const habis = saldo.map((s) => (s.kind === "paylater" ? { ...s, saldo: s.id === 5 ? 100_000 : 0 } : s));
  const r = hitungTagihan(habis, due, "2026-12-31");
  assert.deepEqual(r.grup.map((g) => [g.jatuhTempo, g.total]), [["2027-01-30", 100_000]]);
});
