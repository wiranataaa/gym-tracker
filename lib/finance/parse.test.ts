import { test } from "node:test";
import assert from "node:assert/strict";
import { akunDariTeks, kunciIngatan, parsePesan, type AkunRef, type KatRef } from "./parse.ts";

const akun: AkunRef[] = [
  { id: 1, name: "BCA", kind: "bank", aliases: ["bca"], isDefault: true },
  { id: 2, name: "OCBC", kind: "bank", aliases: ["ocbc"], isDefault: false },
  { id: 3, name: "SeaBank", kind: "bank", aliases: ["seabank", "sea"], isDefault: false },
  { id: 5, name: "GoPay Later", kind: "paylater", aliases: ["gopay later", "gopaylater", "gpl", "gopay"], isDefault: false },
  { id: 6, name: "ShopeePayLater", kind: "paylater", aliases: ["shopeepaylater", "shopee paylater", "spaylater", "spay"], isDefault: false },
];
const kategori: KatRef[] = [
  { id: 10, name: "Food", kind: "expense", keywords: ["makan", "warteg", "kopi", "nasi", "gofood"] },
  { id: 11, name: "Transport", kind: "expense", keywords: ["bensin", "gojek", "grab", "parkir"] },
  { id: 12, name: "Subscriptions", kind: "expense", keywords: ["claude", "netflix", "spotify"] },
  { id: 13, name: "Rent & utilities", kind: "expense", keywords: ["kos", "listrik", "token"] },
  { id: 20, name: "Salary", kind: "income", keywords: ["gaji", "salary"] },
  { id: 21, name: "Other income", kind: "income", keywords: ["bonus", "cashback", "refund"] },
];
const today = "2026-12-14";
const p = (t: string, ingat = new Map<string, number>()) => parsePesan(t, { akun, kategori, today, ingat });

function ok(t: string) {
  const r = p(t);
  assert.equal(r.ok, true, `harus ok: ${t}`);
  return r as Extract<ReturnType<typeof parsePesan>, { ok: true }>;
}

test("pengeluaran dasar, akun utama dipakai kalau nggak disebut", () => {
  const r = ok("warteg 25rb");
  assert.deepEqual([r.jenis, r.jumlah, r.akunId, r.kategoriId, r.catatan, r.akunDitebak], ["expense", 25000, 1, 10, "warteg", true]);
  assert.equal(r.tanggal, today);
});

test("jumlah di depan dan akun disebut", () => {
  const r = ok("25rb kopi susu ocbc");
  assert.deepEqual([r.akunId, r.kategoriId, r.catatan, r.akunDitebak], [2, 10, "kopi susu", false]);
});

test("kata sambung akun dibuang dari catatan", () => {
  assert.equal(ok("bensin 30rb pake bca").catatan, "bensin");
  assert.equal(ok("makan siang 40rb dari seabank").akunId, 3);
});

test("belanja pakai paylater tetap pengeluaran", () => {
  const r = ok("makan 25rb gopay later");
  assert.deepEqual([r.jenis, r.akunId], ["expense", 5]);
  const r2 = ok("bayar kopi 20rb gopay later");
  assert.deepEqual([r2.jenis, r2.akunId, r2.catatan], ["expense", 5, "bayar kopi"]);
});

test("kategori belum dikenal = null, ingatan hasil koreksi dipakai", () => {
  assert.equal(ok("sesuatu aneh 10rb").kategoriId, null);
  const r = p("sesuatu aneh 10rb", new Map([["sesuatu aneh", 11]])) as { kategoriId: number };
  assert.equal(r.kategoriId, 11);
});

test("pemasukan lewat plus atau kata gaji", () => {
  const a = ok("+15jt gaji bca");
  assert.deepEqual([a.jenis, a.jumlah, a.akunId, a.kategoriId], ["income", 15000000, 1, 20]);
  const b = ok("gaji 15jt");
  assert.deepEqual([b.jenis, b.akunId, b.akunDitebak], ["income", 1, true]);
  const c = ok("+ 500rb cashback ocbc");
  assert.deepEqual([c.jenis, c.akunId, c.kategoriId], ["income", 2, 21]);
});

test("transfer antar rekening", () => {
  const a = ok("tf 1jt bca ke ocbc");
  assert.deepEqual([a.jenis, a.akunId, a.keAkunId], ["transfer", 1, 2]);
  const b = ok("transfer 500rb dari seabank ke bca");
  assert.deepEqual([b.akunId, b.keAkunId], [3, 1]);
  const c = ok("pindah 2jt ocbc seabank");
  assert.deepEqual([c.akunId, c.keAkunId], [2, 3]);
});

test("bayar paylater = transfer dari bank ke paylater", () => {
  const a = ok("bayar gopay later 500rb");
  assert.deepEqual([a.jenis, a.akunId, a.keAkunId], ["transfer", 1, 5]);
  const b = ok("bayar shopee paylater 300rb dari ocbc");
  assert.deepEqual([b.akunId, b.keAkunId], [2, 6]);
  const c = ok("lunasi spay 1,2jt seabank");
  assert.deepEqual([c.jenis, c.akunId, c.keAkunId, c.jumlah], ["transfer", 3, 6, 1200000]);
});

test("transfer tanpa dua akun ditolak", () => {
  const r = p("tf 1jt bca");
  assert.equal(r.ok, false);
  assert.equal(p("tf 1jt bca ke bca").ok, false);
});

test("tanggal kemarin dan tanggal eksplisit", () => {
  assert.equal(ok("warteg 25rb kemarin").tanggal, "2026-12-13");
  assert.equal(ok("warteg 25rb 2026-12-10").tanggal, "2026-12-10");
  assert.equal(ok("warteg 25rb 2027-01-10").tanggal, today); // masa depan diabaikan
});

test("nabung ke goal", () => {
  const r = ok("nabung macbook 1jt");
  assert.deepEqual([r.jenis, r.jumlah, r.catatan], ["tabung", 1000000, "macbook"]);
});

test("tanpa jumlah ditolak", () => {
  const r = p("warteg enak banget");
  assert.equal(r.ok, false);
});

test("akun dari teks struk dan kunci ingatan", () => {
  assert.equal(akunDariTeks("QRIS GoPay Later", akun)?.id, 5);
  assert.equal(akunDariTeks("cash", akun), null);
  assert.equal(kunciIngatan("  Warteg   Bu Tini "), "warteg bu tini");
});

test("cara bayar disebut di kalimat: qris, cash, debit", () => {
  const a = ok("makan 25rb qris");
  assert.deepEqual([a.metode, a.catatan, a.kategoriId], ["qris", "makan", 10]);
  const b = ok("kopi 20rb tunai bca");
  assert.deepEqual([b.metode, b.akunId, b.catatan], ["cash", 1, "kopi"]);
  assert.equal(ok("warteg 25rb").metode, null);
  assert.equal(ok("tf 1jt bca ke ocbc").metode, null);
});

test("cash: tanpa akun disebut diambil dari dompet cash, dengan cara bayar cash", () => {
  const dompet = { id: 9, name: "Cash", kind: "cash" as const, aliases: ["cash", "tunai", "dompet"], isDefault: false };
  const akun2 = [...akun, dompet];
  const a = parsePesan("gorengan 5rb cash", { akun: akun2, kategori, today: "2026-12-14" });
  assert.ok(a.ok && a.jenis === "expense");
  if (a.ok) assert.deepEqual([a.akunId, a.metode, a.akunDitebak], [9, "cash", false]);
  const b = parsePesan("parkir 3rb tunai", { akun: akun2, kategori, today: "2026-12-14" });
  assert.ok(b.ok);
  if (b.ok) assert.deepEqual([b.akunId, b.metode], [9, "cash"]);
  // akun lain disebut jelas tetap menang
  const c = parsePesan("parkir 3rb bca", { akun: akun2, kategori, today: "2026-12-14" });
  if (c.ok) assert.equal(c.akunId, 1);
  // tanpa dompet cash: perilaku lama (akun utama + cara bayar cash)
  const d = parsePesan("gorengan 5rb cash", { akun, kategori, today: "2026-12-14" });
  assert.ok(d.ok);
  if (d.ok) assert.deepEqual([d.akunId, d.metode], [1, "cash"]);
});

test("belanja paylater dengan tenor cicilan", () => {
  const akun: AkunRef[] = [
    { id: 1, name: "BCA", kind: "bank", aliases: ["bca"], isDefault: true },
    { id: 8, name: "Traveloka Paylater", kind: "paylater", aliases: ["traveloka", "traveloka paylater"], isDefault: false },
  ];
  const opsi = { akun, kategori: [], today: "2026-12-14" };
  const a = parsePesan("hp baru 3jt traveloka 3x", opsi);
  assert.ok(a.ok && a.jenis === "expense");
  if (a.ok) assert.deepEqual([a.akunId, a.jumlah, a.tenor, a.catatan], [8, 3_000_000, 3, "hp baru"]);
  const b = parsePesan("cicil tiket 1,2jt traveloka paylater 6 bulan", opsi);
  if (b.ok) assert.deepEqual([b.akunId, b.jumlah, b.tenor, b.catatan], [8, 1_200_000, 6, "tiket"]);
  else assert.fail(b.alasan);
  // bukan paylater: "3x" dibiarkan, bukan tenor
  const c = parsePesan("kopi 20rb 3x", opsi);
  assert.ok(c.ok);
  if (c.ok) assert.equal(c.tenor ?? null, null);
  // belanja biasa di paylater tanpa tenor
  const d = parsePesan("tiket 500rb traveloka", opsi);
  if (d.ok) assert.equal(d.tenor ?? null, null);
});
