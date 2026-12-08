import { test } from "node:test";
import assert from "node:assert/strict";
import { bacaFase, posisiRecomp } from "./fase.ts";

test("bacaFase: selain recomp dianggap bulk", () => {
  assert.equal(bacaFase("recomp"), "recomp");
  assert.equal(bacaFase("bulk"), "bulk");
  assert.equal(bacaFase(undefined), "bulk");
  assert.equal(bacaFase("cut"), "bulk");
});

test("posisiRecomp: target ±1 kg", () => {
  assert.equal(posisiRecomp(75.8, 75), "pas");
  assert.equal(posisiRecomp(74, 75), "pas");
  assert.equal(posisiRecomp(76.2, 75), "di_atas");
  assert.equal(posisiRecomp(73.9, 75), "di_bawah");
});
