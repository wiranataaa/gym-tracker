import { test } from "node:test";
import assert from "node:assert/strict";
import { bacaWaktuGym, hariIstirahat, sahPilihan } from "./waktu.ts";

test("hariIstirahat: cuma kalau dipilih Rest day dan belum dibatalkan", () => {
  assert.equal(hariIstirahat({ status: "dilewati", plan: { waktu_gym: "istirahat" } }), true);
  assert.equal(hariIstirahat({ status: "disarankan", plan: { waktu_gym: "istirahat" } }), false); // dibatalkan
  assert.equal(hariIstirahat({ status: "dilewati", plan: [] }), false); // Skip biasa
  assert.equal(hariIstirahat(null), false);
});

test("bacaWaktuGym hanya pagi/malam; sahPilihan juga terima istirahat", () => {
  assert.equal(bacaWaktuGym({ waktu_gym: "istirahat" }), null);
  assert.equal(bacaWaktuGym({ waktu_gym: "malam" }), "malam");
  assert.equal(sahPilihan("istirahat"), true);
  assert.equal(sahPilihan("siang"), false);
});
