import { test } from "node:test";
import assert from "node:assert/strict";
import { hitungTagihan, jatuhTempoBerikut, jatuhTempoSetelah, pecahCicilan, tagihanTerdekat, type RencanaCicilan, type TxTagihan } from "./tagihan.ts";
import type { SaldoAkun } from "./hitung.ts";

test("jatuh tempo berikutnya: hari ini dihitung; setelah: harus sesudah tanggalnya", () => {
  assert.equal(jatuhTempoBerikut(30, "2026-12-14"), "2026-12-30");
  assert.equal(jatuhTempoBerikut(30, "2026-12-30"), "2026-12-30");
  assert.equal(jatuhTempoBerikut(30, "2026-12-31"), "2027-01-30");
  assert.equal(jatuhTempoSetelah(30, "2026-12-14"), "2026-12-30");
  assert.equal(jatuhTempoSetelah(30, "2026-12-30"), "2027-01-30"); // belanja di hari jatuh tempo masuk bulan depan
});

test("tanggal 29-31 di bulan pendek jatuh di hari terakhir bulan itu", () => {
  assert.equal(jatuhTempoBerikut(30, "2027-02-10"), "2027-02-28");
  assert.equal(jatuhTempoBerikut(31, "2027-04-10"), "2027-04-30");
  assert.equal(jatuhTempoBerikut(31, "2028-02-10"), "2028-02-29");
});

test("pecah cicilan: sisa pembulatan masuk cicilan terakhir", () => {
  assert.deepEqual(pecahCicilan(3_000_000, 3), [1_000_000, 1_000_000, 1_000_000]);
  assert.deepEqual(pecahCicilan(1_000_000, 3), [333_333, 333_333, 333_334]);
  assert.deepEqual(pecahCicilan(500_000, 1), [500_000]);
});

const TRV = 8;
const GOP = 5;
const paylater = (id: number, name: string, saldo: number): SaldoAkun => ({ id, name, kind: "paylater", saldo });
const bank: SaldoAkun = { id: 1, name: "BCA", kind: "bank", saldo: 9_000_000 };
const hari = new Map<number, number | null>([[TRV, 30], [GOP, 30]]);
const lama: RencanaCicilan = { id: 1, akunId: TRV, txId: null, catatan: "Traveloka lama", total: 2_000_000, bulan: 2, jatuhTempoPertama: "2026-12-30", dibuat: "2026-12-14" };
const bayar = (id: number, tanggal: string, jumlah: number, ke = TRV): TxTagihan => ({ id, tanggal, jenis: "transfer", jumlah, akunId: 1, keAkunId: ke });
const belanja = (id: number, tanggal: string, jumlah: number, akunId = TRV): TxTagihan => ({ id, tanggal, jenis: "expense", jumlah, akunId, keAkunId: null });
const baca = (r: ReturnType<typeof hitungTagihan>) => r.grup.map((g) => [g.jatuhTempo, g.total]);

test("cicilan lama 2jt / 2 bulan: dua tagihan, 30 Des dan 30 Jan", () => {
  const r = hitungTagihan({ saldo: [bank, paylater(TRV, "Traveloka", 2_000_000)], tanggalJatuhTempo: hari, txs: [], rencana: [lama], today: "2026-12-14" });
  assert.deepEqual(baca(r), [["2026-12-30", 1_000_000], ["2027-01-30", 1_000_000]]);
  assert.equal(r.total, 2_000_000);
  assert.equal(r.cicilan[0].sisaBulan, 2);
  assert.equal(r.cicilan[0].perBulan, 1_000_000);
});

test("bayar tanggal 30 memotong sisa: tinggal Jan", () => {
  const r = hitungTagihan({ saldo: [paylater(TRV, "Traveloka", 1_000_000)], tanggalJatuhTempo: hari, txs: [bayar(10, "2026-12-30", 1_000_000)], rencana: [lama], today: "2026-12-31" });
  assert.deepEqual(baca(r), [["2027-01-30", 1_000_000]]);
  assert.equal(r.cicilan[0].sisaBulan, 1);
});

test("belanja baru dicicil 3 bulan menambah tagihan, berkurang tiap dibayar", () => {
  const beli = belanja(20, "2027-01-03", 3_000_000);
  const dicicil: RencanaCicilan = { id: 2, akunId: TRV, txId: 20, catatan: "HP", total: 0, bulan: 3, jatuhTempoPertama: jatuhTempoSetelah(30, "2027-01-03"), dibuat: "2027-01-03" };
  const txs = [bayar(10, "2026-12-30", 1_000_000), beli];
  const r = hitungTagihan({ saldo: [paylater(TRV, "Traveloka", 4_000_000)], tanggalJatuhTempo: hari, txs, rencana: [lama, dicicil], today: "2027-01-05" });
  // Jan: sisa cicilan lama 1jt + cicilan HP 1jt; lalu Feb (tgl 28) dan Mar 1jt
  assert.deepEqual(baca(r), [["2027-01-30", 2_000_000], ["2027-02-28", 1_000_000], ["2027-03-30", 1_000_000]]);
  assert.equal(r.total, 4_000_000);

  // 30 Jan bayar 2jt -> sisa Feb & Mar
  const r2 = hitungTagihan({ saldo: [paylater(TRV, "Traveloka", 2_000_000)], tanggalJatuhTempo: hari, txs: [...txs, bayar(11, "2027-01-30", 2_000_000)], rencana: [lama, dicicil], today: "2027-01-31" });
  assert.deepEqual(baca(r2), [["2027-02-28", 1_000_000], ["2027-03-30", 1_000_000]]);
  assert.equal(r2.cicilan.find((c) => c.catatan === "HP")?.sisaBulan, 2);
});

test("jumlah cicilan mengikuti jumlah transaksinya kalau diubah; transaksi terhapus = rencana diabaikan", () => {
  const dicicil: RencanaCicilan = { id: 2, akunId: TRV, txId: 20, catatan: "HP", total: 0, bulan: 2, jatuhTempoPertama: "2027-01-30", dibuat: "2027-01-03" };
  const ubah = hitungTagihan({ saldo: [paylater(TRV, "T", 1_200_000)], tanggalJatuhTempo: hari, txs: [belanja(20, "2027-01-03", 1_200_000)], rencana: [dicicil], today: "2027-01-05" });
  assert.deepEqual(baca(ubah), [["2027-01-30", 600_000], ["2027-02-28", 600_000]]);
  const hilang = hitungTagihan({ saldo: [paylater(TRV, "T", 500_000)], tanggalJatuhTempo: hari, txs: [], rencana: [dicicil], today: "2027-01-05" });
  assert.deepEqual(baca(hilang), [["2027-01-30", 500_000]]); // sisa hutang tercatat tetap muncul sebagai "other"
});

test("belanja biasa jatuh tempo penuh di tanggal berikutnya; belanja di hari H masuk bulan depan", () => {
  const txs = [belanja(1, "2026-12-20", 300_000, GOP), belanja(2, "2026-12-30", 100_000, GOP)];
  const r = hitungTagihan({ saldo: [paylater(GOP, "GoPay Later", 400_000)], tanggalJatuhTempo: hari, txs, rencana: [], today: "2026-12-30" });
  assert.deepEqual(baca(r), [["2026-12-30", 300_000], ["2027-01-30", 100_000]]);
});

test("bayar sebagian melunasi yang paling dulu jatuh tempo", () => {
  const txs = [belanja(1, "2026-12-20", 300_000, GOP), belanja(2, "2026-12-30", 100_000, GOP), bayar(3, "2026-12-30", 200_000, GOP)];
  const r = hitungTagihan({ saldo: [paylater(GOP, "GoPay Later", 200_000)], tanggalJatuhTempo: hari, txs, rencana: [], today: "2026-12-31" });
  assert.deepEqual(baca(r), [["2026-12-30", 100_000], ["2027-01-30", 100_000]]);
  assert.equal(r.grup[0].hariLagi, -1); // lewat 1 hari
});

test("utang tanpa jadwal (saldo awal) jatuh tempo di tanggal berikutnya, ikut bergabung dengan tagihan lain", () => {
  const r = hitungTagihan({ saldo: [paylater(GOP, "GoPay Later", 750_000)], tanggalJatuhTempo: hari, txs: [belanja(1, "2026-12-20", 50_000, GOP)], rencana: [], today: "2026-12-14" });
  assert.deepEqual(baca(r), [["2026-12-30", 750_000]]);
  assert.deepEqual(r.grup[0].item[0].rincian.map((x) => x.label).sort(), ["Other balance", "Purchases"]);
});

test("pembayaran sebelum rencana dibuat nggak ikut melunasi cicilan", () => {
  const r = hitungTagihan({ saldo: [paylater(TRV, "T", 2_000_000)], tanggalJatuhTempo: hari, txs: [bayar(5, "2026-11-30", 1_000_000)], rencana: [lama], today: "2026-12-14" });
  assert.deepEqual(baca(r), [["2026-12-30", 1_000_000], ["2027-01-30", 1_000_000]]);
});

test("jadwal lebih besar dari hutang yang tercatat: dipotong dari yang paling akhir dan ditandai", () => {
  const r = hitungTagihan({ saldo: [paylater(TRV, "T", 1_500_000)], tanggalJatuhTempo: hari, txs: [], rencana: [lama], today: "2026-12-14" });
  assert.deepEqual(baca(r), [["2026-12-30", 1_000_000], ["2027-01-30", 500_000]]);
  assert.deepEqual(r.tidakCocok.map((x) => x.kelebihan), [500_000]);
});

test("tanpa tanggal jatuh tempo: dipisah; paylater nol dilewati; terdekat per akun", () => {
  const sa = [paylater(GOP, "GoPay Later", 300_000), paylater(6, "Shopee", 0), paylater(9, "Kredivo", 80_000), paylater(TRV, "T", 2_000_000)];
  const r = hitungTagihan({ saldo: sa, tanggalJatuhTempo: new Map([[GOP, 30], [TRV, 30], [9, null]]), txs: [], rencana: [lama], today: "2026-12-14" });
  assert.deepEqual(r.tanpaTanggal.map((x) => [x.nama, x.jumlah]), [["Kredivo", 80_000]]);
  assert.equal(r.total, 2_380_000);
  assert.equal(tagihanTerdekat(r, TRV)?.jumlah, 1_000_000);
  assert.equal(tagihanTerdekat(r, GOP)?.jumlah, 300_000);
});
