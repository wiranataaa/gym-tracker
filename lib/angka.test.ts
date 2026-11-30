import { test } from "node:test";
import assert from "node:assert/strict";
import { bacaAngka, jepit, nilaiSaatKetik, saringAngka } from "./angka.ts";

test("saringAngka: digits plus one separator", () => {
  assert.equal(saringAngka("74,5kg"), "74,5");
  assert.equal(saringAngka("7a4.,5"), "74.5");
  assert.equal(saringAngka("-12"), "12");
  assert.equal(saringAngka(""), "");
});

test("bacaAngka: comma and dot, half-typed values", () => {
  assert.equal(bacaAngka("74,5"), 74.5);
  assert.equal(bacaAngka("74."), 74);
  assert.equal(bacaAngka(","), null);
  assert.equal(bacaAngka(""), null);
});

test("typing 74 into a 30-250 field never snaps to the limits", () => {
  assert.equal(nilaiSaatKetik("7", 30, 250), null); // used to become 30
  assert.equal(nilaiSaatKetik("74", 30, 250), 74);
  assert.equal(nilaiSaatKetik("74,", 30, 250), 74);
  assert.equal(nilaiSaatKetik("74,5", 30, 250), 74.5);
  assert.equal(nilaiSaatKetik("740", 30, 250), null); // used to become 250
});

test("typing a calorie target digit by digit (1800-4500)", () => {
  assert.deepEqual(["2", "27", "270", "2700"].map((t) => nilaiSaatKetik(t, 1800, 4500)), [null, null, null, 2700]);
});

test("jepit rounds and clamps when leaving the field", () => {
  assert.equal(jepit(12, 30, 250), 30);
  assert.equal(jepit(999, 30, 250), 250);
  assert.equal(jepit(74.456, 30, 250), 74.46);
});
