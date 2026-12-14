import { test } from "node:test";
import assert from "node:assert/strict";
import { adaUang, bacaRp, cariUang, fmtRp, fmtRpRingkas } from "./uang.ts";

const idr = (s: string) => cariUang(s.split(/\s+/))?.idr ?? null;

test("format rupiah", () => {
  assert.equal(fmtRp(25000), "Rp 25.000");
  assert.equal(fmtRp(1500000), "Rp 1.500.000");
  assert.equal(fmtRp(-300000), "-Rp 300.000");
  assert.equal(fmtRp(0), "Rp 0");
});

test("format ringkas", () => {
  assert.equal(fmtRpRingkas(25000), "25 rb");
  assert.equal(fmtRpRingkas(1500000), "1,5 jt");
  assert.equal(fmtRpRingkas(15000000), "15 jt");
  assert.equal(fmtRpRingkas(2300000000), "2,3 M");
  assert.equal(fmtRpRingkas(500), "500");
});

test("baca berbagai penulisan uang", () => {
  assert.equal(idr("25rb"), 25000);
  assert.equal(idr("25k"), 25000);
  assert.equal(idr("25 rb"), 25000);
  assert.equal(idr("1,5jt"), 1500000);
  assert.equal(idr("1.5jt"), 1500000);
  assert.equal(idr("15jt"), 15000000);
  assert.equal(idr("25.000"), 25000);
  assert.equal(idr("1.500.000"), 1500000);
  assert.equal(idr("25000"), 25000);
  assert.equal(idr("Rp25.000"), 25000);
  assert.equal(idr("Rp 25.000"), 25000);
  assert.equal(idr("rp 50"), 50);
  assert.equal(idr("1.500rb"), 1500000);
  assert.equal(idr("25rb,"), 25000);
  assert.equal(idr("+15jt"), 15000000);
  assert.equal(idr("+ 15jt"), 15000000);
});

test("angka latihan dan jumlah kecil bukan uang", () => {
  assert.equal(idr("bench 60x10x3"), null);
  assert.equal(idr("bench 60 10,10,9"), null);
  assert.equal(idr("squat 80 8 8 7 rpe8"), null);
  assert.equal(idr("cardio 20 10 5.5"), null);
  assert.equal(idr("beli 2 kopi"), null);
  assert.equal(adaUang("bench 100x10"), false);
  assert.equal(adaUang("warteg 25rb"), true);
  assert.equal(adaUang("+15jt gaji bca"), true);
});

test("ambil yang pertama kalau ada beberapa", () => {
  const t = "beli 2 kopi 50rb bca".split(" ");
  const h = cariUang(t)!;
  assert.equal(h.idr, 50000);
  assert.equal(t[h.mulai], "50rb");
});

test("kolom isian", () => {
  assert.equal(bacaRp("1,5jt"), 1500000);
  assert.equal(bacaRp("25000"), 25000);
  assert.equal(bacaRp("Rp 25.000"), 25000);
  assert.equal(bacaRp("abc"), null);
  assert.equal(bacaRp("0"), null);
  assert.equal(bacaRp("25rb warteg"), null);
});
