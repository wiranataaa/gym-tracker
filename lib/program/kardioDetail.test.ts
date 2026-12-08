import { test } from "node:test";
import assert from "node:assert/strict";
import { bacaPerintahKardio, rapikanIncline, rapikanSpeed, teksKardio } from "./kardioDetail.ts";

test("cardio: menit saja", () => {
  assert.deepEqual(bacaPerintahKardio("20"), { menit: 20, inclinePct: null, speedKmh: null });
  assert.deepEqual(bacaPerintahKardio("20 min"), { menit: 20, inclinePct: null, speedKmh: null });
});

test("cardio: urutan menit incline speed", () => {
  assert.deepEqual(bacaPerintahKardio("20 10 5.5"), { menit: 20, inclinePct: 10, speedKmh: 5.5 });
  assert.deepEqual(bacaPerintahKardio("15 12"), { menit: 15, inclinePct: 12, speedKmh: null });
});

test("cardio: label dan satuan, urutan bebas, koma desimal", () => {
  assert.deepEqual(bacaPerintahKardio("20 incline 10 speed 5,5"), { menit: 20, inclinePct: 10, speedKmh: 5.5 });
  assert.deepEqual(bacaPerintahKardio("speed 6 20 incline 8"), { menit: 20, inclinePct: 8, speedKmh: 6 });
  assert.deepEqual(bacaPerintahKardio("20 i10 s5.5"), { menit: 20, inclinePct: 10, speedKmh: 5.5 });
  assert.deepEqual(bacaPerintahKardio("20min 10% 5.5kmh"), { menit: 20, inclinePct: 10, speedKmh: 5.5 });
  assert.deepEqual(bacaPerintahKardio("5.5 km/h 10% 20"), { menit: 20, inclinePct: 10, speedKmh: 5.5 });
});

test("cardio: tolak yang aneh", () => {
  assert.equal(bacaPerintahKardio(""), "salah");
  assert.equal(bacaPerintahKardio("jalan"), "salah");
  assert.equal(bacaPerintahKardio("20 jalan santai"), "salah");
  assert.equal(bacaPerintahKardio("20.5"), "salah");
  assert.equal(bacaPerintahKardio("300"), "salah");
  assert.equal(bacaPerintahKardio("20 45 5"), "salah"); // incline 45% nggak ada
  assert.equal(bacaPerintahKardio("20 10 40"), "salah"); // 40 km/jam
  assert.equal(bacaPerintahKardio("20 10 5 7"), "salah");
});

test("rapikan incline dan speed", () => {
  assert.equal(rapikanIncline(null), null);
  assert.equal(rapikanIncline(0), 0);
  assert.equal(rapikanIncline(10.04), 10);
  assert.equal(rapikanIncline(31), undefined);
  assert.equal(rapikanSpeed(0), null);
  assert.equal(rapikanSpeed(0.5), undefined);
  assert.equal(rapikanSpeed(5.55), 5.6);
});

test("teks kardio", () => {
  assert.equal(teksKardio(20, null), "20 min");
  assert.equal(teksKardio(20, { inclinePct: 10, speedKmh: 5.5 }), "20 min · incline 10% · 5.5 km/h");
  assert.equal(teksKardio(15, { inclinePct: null, speedKmh: 6 }), "15 min · 6 km/h");
  assert.equal(teksKardio(15, { inclinePct: 0, speedKmh: null }), "15 min · incline 0%");
});
