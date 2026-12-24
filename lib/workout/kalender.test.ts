import assert from "node:assert/strict";
import test from "node:test";
import { bulanValid, jumlahHari, susunKalender } from "./kalender.ts";

test("jumlahHari termasuk tahun kabisat", () => {
  assert.equal(jumlahHari("2026-12"), 31);
  assert.equal(jumlahHari("2027-02"), 28);
  assert.equal(jumlahHari("2028-02"), 29);
});

test("bulanValid menolak format aneh", () => {
  assert.equal(bulanValid("2026-12"), true);
  for (const s of ["2026-13", "2026-1", "abc", "", undefined, null]) assert.equal(bulanValid(s), false, String(s));
});

test("susunKalender: kolom mulai Senin, tanda latihan, kardio, hari ini, masa depan", () => {
  // 1 Des 2026 = Selasa, jadi ada satu kotak kosong
  const k = susunKalender("2026-12", {
    sesi: [{ id: 7, date: "2026-12-01" }, { id: 8, date: "2026-12-01" }, { id: 9, date: "2026-12-03" }, { id: 1, date: "2026-11-30" }],
    kardio: ["2026-12-03", "2026-12-05"],
    today: "2026-12-10",
  });
  assert.equal(k.label, "December 2026");
  assert.equal(k.kotak.length, 32);
  assert.equal(k.kotak[0], null);
  assert.equal(k.kotak[1]?.angka, 1);
  assert.equal(k.kotak[1]?.sesiId, 7);
  // dua hari latihan walau tiga sesi di bulan ini; sesi bulan lain diabaikan
  assert.equal(k.hariLatihan, 2);
  // kardio di hari latihan tidak dihitung sebagai hari kardio
  assert.equal(k.hariKardio, 1);
  const hari = (n: number) => k.kotak.find((h) => h?.angka === n)!;
  assert.equal(hari(3)!.kardio, false);
  assert.equal(hari(5)!.kardio, true);
  assert.equal(hari(10)!.hariIni, true);
  assert.equal(hari(10)!.depan, false);
  assert.equal(hari(11)!.depan, true);
});

test("susunKalender: bulan yang mulai hari Minggu dapat enam kotak kosong", () => {
  const k = susunKalender("2026-11", { sesi: [], kardio: [], today: "2026-12-24" });
  assert.equal(k.kotak.filter((h) => h === null).length, 6);
  assert.equal(k.hariLatihan, 0);
});
