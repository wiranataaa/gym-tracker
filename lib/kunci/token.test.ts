import { test } from "node:test";
import assert from "node:assert/strict";
import { bacaToken, buatToken, masihBerlaku } from "./token.ts";

const RAHASIA = "rahasia-uji";
const SEKARANG = 1_800_000_000_000;

test("token yang benar terbaca dan masih berlaku sebelum exp", () => {
  const t = bacaToken(buatToken(SEKARANG + 60_000, 5, RAHASIA), RAHASIA);
  assert.deepEqual(t, { exp: SEKARANG + 60_000, idleMenit: 5 });
  assert.equal(masihBerlaku(t, SEKARANG), true);
  assert.equal(masihBerlaku(t, SEKARANG + 60_000), false);
});

test("token dengan tanda tangan salah, rahasia lain, atau diubah ditolak", () => {
  const asli = buatToken(SEKARANG + 60_000, 5, RAHASIA);
  assert.equal(bacaToken(asli, "rahasia-lain"), null);
  const [exp, idle, sig] = asli.split(".");
  assert.equal(bacaToken(`${Number(exp) + 3_600_000}.${idle}.${sig}`, RAHASIA), null);
  assert.equal(bacaToken(`${exp}.60.${sig}`, RAHASIA), null);
  assert.equal(bacaToken(`${exp}.${idle}.abc`, RAHASIA), null);
});

test("token kosong, rusak, atau tanpa rahasia ditolak", () => {
  assert.equal(bacaToken(undefined, RAHASIA), null);
  assert.equal(bacaToken("", RAHASIA), null);
  assert.equal(bacaToken("a.b.c", RAHASIA), null);
  assert.equal(bacaToken(buatToken(SEKARANG, 5, RAHASIA), ""), null);
  assert.equal(masihBerlaku(null, SEKARANG), false);
});
