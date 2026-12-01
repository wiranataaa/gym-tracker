import { test } from "node:test";
import assert from "node:assert/strict";
import { bacaDipakai, catatanBasi, sesiBasi, type Tercatat } from "./kesimpulanCek.ts";

// Kasus nyata 30 Nov 2026: kesimpulan dibuat sebelum makan malam dan whey dicatat
const RAW = { nutrisi_hari_ini: { kcal: 1860, protein_g: 63, target_kcal: 2700, target_protein_g: 135, jumlah_makan_tercatat: 3 } };

const kini = (p: Partial<Tercatat> = {}): Tercatat => ({ kcal: 1860, proteinG: 63, makan: 3, suplemen: [{ nama: "Creatine", diminum: 1 }], ...p });

test("bacaDipakai: kesimpulan lama tanpa suplemen tetap terbaca", () => {
  assert.deepEqual(bacaDipakai(RAW), { kcal: 1860, proteinG: 63, makan: 3, suplemen: null });
});

test("bacaDipakai: suplemen ikut dibaca, bentuk aneh diabaikan", () => {
  assert.deepEqual(bacaDipakai({ ...RAW, suplemen: [{ nama: "Creatine", diminum: 1 }, { nama: 5 }, null] })?.suplemen, [{ nama: "Creatine", diminum: 1 }]);
  assert.equal(bacaDipakai(null), null);
  assert.equal(bacaDipakai({}), null);
  assert.equal(bacaDipakai({ nutrisi_hari_ini: { kcal: "1860" } }), null);
});

test("catatanBasi: makan bertambah -> disebut angka sebelum dan sesudah", () => {
  const t = catatanBasi(bacaDipakai(RAW), kini({ kcal: 2844.9, proteinG: 140.7, makan: 6 }));
  assert.ok(t?.includes("1,860 → 2,845 kcal"));
  assert.ok(t?.includes("63 → 141 g"));
});

test("catatanBasi: sama (beda desimal saja) atau nggak ada pembanding -> null", () => {
  assert.equal(catatanBasi(bacaDipakai(RAW), kini({ kcal: 1860.3, proteinG: 63.4 })), null);
  assert.equal(catatanBasi(null, kini()), null);
});

test("sesiBasi: milik sesi lain, set berubah, cocok, atau kesimpulan lama tanpa id sesi", () => {
  assert.ok(sesiBasi({ session_id: 44, total_set_kerja: 13 }, 45, 13)?.includes("another workout"));
  assert.ok(sesiBasi({ session_id: 44, total_set_kerja: 13 }, 44, 12)?.includes("13 → 12"));
  assert.equal(sesiBasi({ session_id: 44, total_set_kerja: 13 }, 44, 13), null);
  assert.equal(sesiBasi({ total_set_kerja: 13 }, 44, 13), null);
  assert.equal(sesiBasi(null, 44, 13), null);
});

test("catatanBasi: cuma suplemen yang berubah (creatine nggak punya kalori)", () => {
  const dipakai = kini({ suplemen: [{ nama: "Creatine", diminum: 0 }] });
  assert.ok(catatanBasi(dipakai, kini())?.includes("Creatine"));
  assert.equal(catatanBasi(kini(), kini()), null);
});
