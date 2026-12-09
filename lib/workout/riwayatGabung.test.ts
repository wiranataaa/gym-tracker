import { test } from "node:test";
import assert from "node:assert/strict";
import { gabungRiwayat } from "./riwayatGabung.ts";

const s = (id: number, date: string) => ({ id, date });
const k = (tanggal: string) => ({ tanggal, menit: 30 });

test("riwayat: kardio hari istirahat masuk di antara sesi, terbaru dulu", () => {
  const r = gabungRiwayat([s(48, "2026-12-09"), s(47, "2026-12-07")], [k("2026-12-08")]);
  assert.deepEqual(
    r.map((x) => (x.jenis === "sesi" ? `S${x.sesi.id}` : `K${x.tanggal}`)),
    ["S48", "K2026-12-08", "S47"],
  );
});

test("riwayat: tanggal sama, sesi di atas kardio; urutan sesi sehari dipertahankan", () => {
  const r = gabungRiwayat([s(5, "2026-12-08"), s(4, "2026-12-08")], [k("2026-12-08")]);
  assert.deepEqual(r.map((x) => (x.jenis === "sesi" ? x.sesi.id : "K")), [5, 4, "K"]);
});

test("riwayat: cuma kardio atau kosong", () => {
  assert.equal(gabungRiwayat([], [k("2026-12-08")])[0].jenis, "kardio");
  assert.deepEqual(gabungRiwayat([], []), []);
});
