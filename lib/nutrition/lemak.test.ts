import { test } from "node:test";
import assert from "node:assert/strict";
import { batasLemak, kalimatLemak, persenKaloriDariLemak, persenLemak, sisaLemak, statusLemak } from "./lemak.ts";

test("batas lemak mengikuti target kalori, dibulatkan 5 g", () => {
  assert.deepEqual(batasLemak(2500), { minG: 55, maksG: 75 });
  assert.deepEqual(batasLemak(2700), { minG: 60, maksG: 80 });
  assert.deepEqual(batasLemak(2450), { minG: 55, maksG: 75 });
  assert.deepEqual(batasLemak(2200), { minG: 50, maksG: 65 });
});

test("status lemak: aman, hampir, lewat", () => {
  assert.equal(statusLemak(50, 75), "aman");
  assert.equal(statusLemak(63.75, 75), "hampir");
  assert.equal(statusLemak(75, 75), "hampir");
  assert.equal(statusLemak(75.1, 75), "lewat");
  assert.equal(statusLemak(120, 75), "lewat");
});

test("sisa dan persen lemak (kelebihan tetap kelihatan)", () => {
  assert.equal(sisaLemak(62, 75), 13);
  assert.equal(sisaLemak(118, 75), -43);
  assert.equal(persenLemak(118, 75), 157);
  assert.equal(persenLemak(0, 75), 0);
});

test("porsi kalori dari lemak", () => {
  assert.equal(persenKaloriDariLemak(75, 2500), 27);
  assert.equal(persenKaloriDariLemak(0, 0), 0);
});

test("kalimat lemak", () => {
  assert.equal(kalimatLemak(40, 75), "35 g of room left");
  assert.equal(kalimatLemak(70, 75), "only 5 g of room left");
  assert.equal(kalimatLemak(118, 75), "43 g over the limit");
});
