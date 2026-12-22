import assert from "node:assert/strict";
import test from "node:test";
import { cocokPin, hashPin, jedaSetelahGagal, pinValid } from "./pin.ts";

test("pinValid: hanya 4 sampai 8 digit", () => {
  for (const ok of ["1234", "123456", "12345678"]) assert.equal(pinValid(ok), true, ok);
  for (const salah of ["123", "123456789", "12a4", "12 34", "", "١٢٣٤"]) assert.equal(pinValid(salah), false, salah);
  assert.equal(pinValid(1234), false);
  assert.equal(pinValid(null), false);
});

test("hashPin: tidak menyimpan angka polos, salt beda tiap kali, cocokPin benar/salah", () => {
  const a = hashPin("4821");
  const b = hashPin("4821");
  assert.notEqual(a, b);
  assert.ok(!a.includes("4821"));
  assert.equal(cocokPin("4821", a), true);
  assert.equal(cocokPin("4821", b), true);
  assert.equal(cocokPin("4822", a), false);
  assert.equal(cocokPin("482", a), false);
});

test("cocokPin: simpanan kosong atau rusak = salah", () => {
  assert.equal(cocokPin("1234", null), false);
  assert.equal(cocokPin("1234", ""), false);
  assert.equal(cocokPin("1234", "abc"), false);
  assert.equal(cocokPin("1234", "zz:"), false);
});

test("jedaSetelahGagal: jeda tiap kelipatan 5 salah, makin lama", () => {
  assert.equal(jedaSetelahGagal(0), 0);
  assert.equal(jedaSetelahGagal(1), 0);
  assert.equal(jedaSetelahGagal(4), 0);
  assert.equal(jedaSetelahGagal(5), 60_000);
  assert.equal(jedaSetelahGagal(6), 0);
  assert.equal(jedaSetelahGagal(10), 5 * 60_000);
  assert.equal(jedaSetelahGagal(15), 15 * 60_000);
  assert.equal(jedaSetelahGagal(20), 60 * 60_000);
  assert.equal(jedaSetelahGagal(100), 60 * 60_000);
});
