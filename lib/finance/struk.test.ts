import { test } from "node:test";
import assert from "node:assert/strict";
import type { StrukData } from "../ai/struk.ts";
import type { AkunRef, KatRef } from "./parse.ts";
import { siapkanDariStruk } from "./struk.ts";

const akun: AkunRef[] = [
  { id: 1, name: "BCA", kind: "bank", aliases: ["bca"], isDefault: true },
  { id: 2, name: "OCBC", kind: "bank", aliases: ["ocbc"], isDefault: false },
  { id: 5, name: "GoPay Later", kind: "paylater", aliases: ["gopay later", "gopay"], isDefault: false },
];
const kategori: KatRef[] = [
  { id: 10, name: "Food", kind: "expense", keywords: ["kopi", "makan"] },
  { id: 14, name: "Groceries", kind: "expense", keywords: ["indomaret"] },
];
const dasar: StrukData = { ada_transaksi: true, jumlah_rp: 87500, toko: "Indomaret", tanggal: "2026-12-12", kategori: "Groceries", metode: "QRIS", catatan: "groceries Indomaret", item: [], keyakinan: "tinggi" };
const o = { akun, kategori, ingat: new Map<string, number>(), today: "2026-12-14" };

test("struk biasa: kategori dari AI, rekening utama, QRIS jadi cara bayar", () => {
  const r = siapkanDariStruk(dasar, o)!;
  assert.deepEqual([r.jumlah, r.kategoriId, r.akunId, r.metode, r.tanggal, r.akunDikenali], [87500, 14, 1, "qris", "2026-12-12", false]);
});

test("rekening dikenali dari tulisan di struk atau caption", () => {
  assert.equal(siapkanDariStruk({ ...dasar, metode: "GoPay Later" }, o)!.akunId, 5);
  assert.equal(siapkanDariStruk(dasar, { ...o, caption: "struk ocbc" })!.akunId, 2);
});

test("kategori yang pernah dikoreksi menang atas tebakan AI", () => {
  const r = siapkanDariStruk(dasar, { ...o, ingat: new Map([["groceries indomaret", 10]]) })!;
  assert.equal(r.kategoriId, 10);
});

test("kata kunci pos Nata menang atas tebakan AI, AI jadi cadangan", () => {
  const kat2: KatRef[] = [...kategori, { id: 15, name: "Entertainment", kind: "expense", keywords: ["latte", "kopi"] }];
  const latte: StrukData = { ...dasar, toko: "FamilyMart", catatan: "hot cafe latte", kategori: "Food" };
  assert.equal(siapkanDariStruk(latte, { ...o, kategori: kat2 })!.kategoriId, 15);
  // tanpa kata kunci yang cocok, pakai tebakan AI
  assert.equal(siapkanDariStruk({ ...latte, catatan: "snack aneh" }, { ...o, kategori: kat2 })!.kategoriId, 10);
});

test("tanggal aneh atau di masa depan diganti hari ini", () => {
  assert.equal(siapkanDariStruk({ ...dasar, tanggal: "2027-02-01" }, o)!.tanggal, "2026-12-14");
  assert.equal(siapkanDariStruk({ ...dasar, tanggal: "2026-01-01" }, o)!.tanggal, "2026-12-14");
  assert.equal(siapkanDariStruk({ ...dasar, tanggal: "" }, o)!.tanggal, "2026-12-14");
});

test("tahun yang salah tebak dibetulkan", () => {
  assert.equal(siapkanDariStruk({ ...dasar, tanggal: "2025-12-12" }, o)!.tanggal, "2026-12-12");
});

test("bukan struk atau jumlah nol ditolak", () => {
  assert.equal(siapkanDariStruk({ ...dasar, ada_transaksi: false }, o), null);
  assert.equal(siapkanDariStruk({ ...dasar, jumlah_rp: 0 }, o), null);
});

test("struk campur: tiap barang dapat pos sendiri (kata kunci, lalu AI, lalu pos struk)", () => {
  const kat3: KatRef[] = [...kategori, { id: 4, name: "Household", kind: "expense", keywords: ["sabun", "detergen"] }, { id: 5, name: "Entertainment", kind: "expense", keywords: ["buah", "cemilan"] }];
  const d: StrukData = {
    ...dasar,
    jumlah_rp: 99_000,
    item: [
      { nama: "Lifebuoy sabun", harga_rp: 52_000, kategori: "Household" },
      { nama: "Apel fuji", harga_rp: 20_000, kategori: "Entertainment" }, // tanpa kata kunci -> tebakan AI
      { nama: "Keripik buah", harga_rp: 18_000, kategori: "" }, // kata kunci "buah"
      { nama: "Barang aneh", harga_rp: 5_000, kategori: "" }, // semua gagal -> pos struk
    ],
  };
  const r = siapkanDariStruk(d, { ...o, kategori: kat3 })!;
  assert.deepEqual(r.item.map((i) => [i.nama, i.kategoriId]), [["Lifebuoy sabun", 4], ["Apel fuji", 5], ["Keripik buah", 5], ["Barang aneh", 14]]);
  assert.equal(r.toko, "Indomaret");
});
