import { test } from "node:test";
import assert from "node:assert/strict";
import { alokasiStruk, catatanGrup } from "./split.ts";

const it = (nama: string, harga: number, kategoriId: number | null) => ({ nama, harga, kategoriId });
const jumlah = (r: ReturnType<typeof alokasiStruk>) => r.grup.reduce((a, g) => a + g.jumlah, 0);

test("harga sudah termasuk pajak: tiap pos persis harga barangnya", () => {
  const r = alokasiStruk([it("sabun", 52_000, 4), it("apel", 38_000, 5)], 90_000);
  assert.deepEqual(r.grup.map((g) => [g.kategoriId, g.subtotal, g.jumlah]), [[4, 52_000, 52_000], [5, 38_000, 38_000]]);
  assert.equal(r.selisih, 0);
  assert.equal(r.wajar, true);
});

test("pajak/service di luar harga barang dibagi sebanding, total tetap persis", () => {
  // barang 90.000 + pajak 9.000 = 99.000 dibayar
  const r = alokasiStruk([it("sabun", 52_000, 4), it("apel", 38_000, 5)], 99_000);
  assert.deepEqual(r.grup.map((g) => g.jumlah), [57_200, 41_800]);
  assert.equal(jumlah(r), 99_000);
  assert.equal(r.selisih, 9_000);
  assert.equal(r.wajar, true);
});

test("diskon (total lebih kecil dari jumlah barang) juga dibagi sebanding", () => {
  const r = alokasiStruk([it("a", 60_000, 1), it("b", 40_000, 2)], 90_000);
  assert.deepEqual(r.grup.map((g) => g.jumlah), [54_000, 36_000]);
  assert.equal(r.selisih, -10_000);
});

test("pembulatan: jumlah selalu persis total (sisa terbesar)", () => {
  const r = alokasiStruk([it("a", 10, 1), it("b", 10, 2), it("c", 10, 3)], 100);
  assert.equal(jumlah(r), 100);
  assert.deepEqual(r.grup.map((g) => g.jumlah).sort(), [33, 33, 34]);
  const r2 = alokasiStruk([it("a", 12_345, 1), it("b", 6_789, 2), it("c", 3_333, 3), it("d", 777, null)], 25_001);
  assert.equal(jumlah(r2), 25_001);
});

test("barang satu pos digabung, satu pos = satu bagian", () => {
  const r = alokasiStruk([it("sabun", 20_000, 4), it("detergen", 30_000, 4)], 55_000);
  assert.equal(r.grup.length, 1);
  assert.deepEqual([r.grup[0].item, r.grup[0].subtotal, r.grup[0].jumlah], [["sabun", "detergen"], 50_000, 55_000]);
});

test("selisih terlalu besar ditandai nggak wajar", () => {
  const r = alokasiStruk([it("a", 40_000, 1)], 100_000);
  assert.equal(r.wajar, false);
  assert.equal(jumlah(r), 100_000);
});

test("tanpa barang terbaca: satu bagian utuh tanpa pos", () => {
  const r = alokasiStruk([], 87_500);
  assert.deepEqual(r.grup.map((g) => [g.kategoriId, g.jumlah]), [[null, 87_500]]);
  assert.equal(r.wajar, false);
  assert.equal(alokasiStruk([it("x", 0, 1), it("y", -5000, 2)], 10_000).grup.length, 1);
});

test("lebih dari 6 pos: yang terkecil digabung, total tetap", () => {
  const r = alokasiStruk(Array.from({ length: 8 }, (_, i) => it(`i${i}`, 10_000 - i * 1000, i + 1)), 100_000);
  assert.equal(r.grup.length, 6);
  assert.equal(jumlah(r), 100_000);
});

test("catatan per bagian dipotong 120 huruf", () => {
  assert.equal(catatanGrup("FamilyMart", { kategoriId: 4, item: ["sabun", "detergen"], subtotal: 1, jumlah: 1 }), "FamilyMart: sabun, detergen");
  assert.equal(catatanGrup("", { kategoriId: 4, item: ["x".repeat(200)], subtotal: 1, jumlah: 1 }).length, 120);
});
