import { test } from "node:test";
import assert from "node:assert/strict";
import { ambilTag, bacaKapan, kapanTeks, kejadianBerikut, menitTelat, perluDikirim, runutanJurnal, selisihHari, tanggalValid, waktuPingTiba, type ReminderLite } from "./waktu.ts";

const TODAY = "2026-12-21"; // Senin

test("tag diambil dari #kata, huruf kecil, unik", () => {
  assert.deepEqual(ambilTag("ide konten #Reels dan #gym #reels"), ["reels", "gym"]);
  assert.deepEqual(ambilTag("tidak ada tag, harga 5#6"), []);
});

test("bacaKapan: besok, lusa, hari ini", () => {
  assert.deepEqual(bacaKapan("besok bayar listrik", TODAY), { tanggal: "2026-12-22", jam: null, sisa: "bayar listrik" });
  assert.equal(bacaKapan("lusa servis motor", TODAY)?.tanggal, "2026-12-23");
  assert.equal(bacaKapan("today call mom", TODAY)?.tanggal, TODAY);
});

test("bacaKapan: +N hari/minggu/bulan", () => {
  assert.equal(bacaKapan("+3d cek mobil", TODAY)?.tanggal, "2026-12-24");
  assert.equal(bacaKapan("2 minggu dokter gigi", TODAY)?.tanggal, "2027-01-04");
  assert.equal(bacaKapan("1 month renew domain", TODAY)?.tanggal, "2027-01-21");
});

test("bacaKapan: nama hari = hari itu berikutnya (bukan hari ini)", () => {
  assert.equal(bacaKapan("friday gym buddy", TODAY)?.tanggal, "2026-12-25");
  assert.equal(bacaKapan("senin rapat", TODAY)?.tanggal, "2026-12-28");
  assert.equal(bacaKapan("minggu ibadah", TODAY)?.tanggal, "2026-12-27");
});

test("bacaKapan: tanggal dengan nama bulan dan format angka", () => {
  assert.equal(bacaKapan("25 dec natal", TODAY)?.tanggal, "2026-12-25");
  assert.equal(bacaKapan("25 desember natal", TODAY)?.tanggal, "2026-12-25");
  assert.equal(bacaKapan("dec 25 natal", TODAY)?.tanggal, "2026-12-25");
  assert.equal(bacaKapan("3/1 tahun baru", TODAY)?.tanggal, "2027-01-03"); // sudah lewat tahun ini -> tahun depan
  assert.equal(bacaKapan("2027-03-10 lebaran", TODAY)?.tanggal, "2027-03-10");
  assert.equal(bacaKapan("10-03-2027 lebaran", TODAY)?.tanggal, "2027-03-10");
});

test("bacaKapan: jam opsional", () => {
  assert.deepEqual(bacaKapan("besok 14:30 meeting", TODAY), { tanggal: "2026-12-22", jam: "14:30", sisa: "meeting" });
  assert.equal(bacaKapan("besok @9.05 sarapan", TODAY)?.jam, "09:05");
  assert.equal(bacaKapan("25 dec jam 19:00 makan malam", TODAY)?.jam, "19:00");
  assert.equal(bacaKapan("besok 7:15pm call", TODAY)?.jam, "19:15");
});

test("bacaKapan: bukan tanggal -> null; tanggal mustahil ditolak", () => {
  assert.equal(bacaKapan("beli susu besok", TODAY), null);
  assert.equal(bacaKapan("31/2 aneh", TODAY), null);
  assert.equal(bacaKapan("30 feb 2027 aneh", TODAY), null);
});

test("tanggalValid", () => {
  assert.ok(tanggalValid("2028-02-29"));
  assert.ok(!tanggalValid("2027-02-29"));
  assert.ok(!tanggalValid("2027-13-01"));
});

test("kejadianBerikut: weekly, monthly (tanggal 31 menyesuaikan), yearly", () => {
  assert.equal(kejadianBerikut("2026-12-14", "weekly", TODAY), "2026-12-21");
  assert.equal(kejadianBerikut("2026-12-10", "weekly", TODAY), "2026-12-24");
  assert.equal(kejadianBerikut("2026-10-31", "monthly", "2026-12-21"), "2026-12-31");
  assert.equal(kejadianBerikut("2026-01-31", "monthly", "2027-02-10"), "2027-02-28");
  assert.equal(kejadianBerikut("2020-03-05", "yearly", "2026-12-21"), "2027-03-05");
  assert.equal(kejadianBerikut("2026-03-05", "none", "2026-12-21"), "2026-03-05");
});

const r = (patch: Partial<ReminderLite> = {}): ReminderLite => ({ id: 1, remind_date: "2026-12-25", repeat: "none", alerts: [1, 0], is_done: false, ...patch });

test("pengingat: H-1 dikirim sehari sebelumnya, hari-H dikirim di harinya", () => {
  assert.deepEqual(perluDikirim(r(), "2026-12-23", new Set()), []);
  assert.deepEqual(perluDikirim(r(), "2026-12-24", new Set()), [{ occurrence: "2026-12-25", alertDays: 1 }]);
  assert.deepEqual(perluDikirim(r(), "2026-12-25", new Set(["2026-12-25|1"])), [{ occurrence: "2026-12-25", alertDays: 0 }]);
});

test("pengingat: yang sudah terkirim tidak dikirim lagi", () => {
  assert.deepEqual(perluDikirim(r(), "2026-12-24", new Set(["2026-12-25|1"])), []);
});

test("pengingat: cron terlewat -> menyusul, tapi cuma satu pesan paling dekat", () => {
  assert.deepEqual(perluDikirim(r(), "2026-12-25", new Set()), [{ occurrence: "2026-12-25", alertDays: 0 }]);
});

test("pengingat: alert 3 hari dan 7 hari sebelumnya", () => {
  const x = r({ alerts: [7, 3, 0] });
  assert.deepEqual(perluDikirim(x, "2026-12-18", new Set()), [{ occurrence: "2026-12-25", alertDays: 7 }]);
  assert.deepEqual(perluDikirim(x, "2026-12-22", new Set(["2026-12-25|7"])), [{ occurrence: "2026-12-25", alertDays: 3 }]);
});

test("pengingat: selesai tidak dikirim; terlewat dikabari sekali dalam 3 hari", () => {
  assert.deepEqual(perluDikirim(r({ is_done: true }), "2026-12-24", new Set()), []);
  assert.deepEqual(perluDikirim(r(), "2026-12-26", new Set(["2026-12-25|1", "2026-12-25|0"])), [{ occurrence: "2026-12-25", alertDays: -1 }]);
  assert.deepEqual(perluDikirim(r(), "2026-12-26", new Set(["2026-12-25|-1"])), []);
  assert.deepEqual(perluDikirim(r(), "2026-12-30", new Set()), []);
});

test("pengingat berulang: pakai kejadian berikutnya, tidak pernah 'terlewat'", () => {
  const w = r({ remind_date: "2026-12-14", repeat: "weekly", alerts: [1, 0] });
  assert.deepEqual(perluDikirim(w, "2026-12-27", new Set()), [{ occurrence: "2026-12-28", alertDays: 1 }]);
});

test("kapanTeks dan selisihHari", () => {
  assert.equal(selisihHari("2026-12-21", "2026-12-25"), 4);
  assert.equal(kapanTeks(TODAY, TODAY), "today");
  assert.equal(kapanTeks("2026-12-22", TODAY), "tomorrow");
  assert.equal(kapanTeks("2026-12-25", TODAY), "in 4 days");
  assert.equal(kapanTeks("2027-01-25", TODAY), "");
});

test("runutan jurnal", () => {
  assert.equal(runutanJurnal(["2026-12-21", "2026-12-20", "2026-12-19", "2026-12-17"], TODAY), 3);
  assert.equal(runutanJurnal(["2026-12-20", "2026-12-19"], TODAY), 2); // hari ini belum, kemarin ada
  assert.equal(runutanJurnal(["2026-12-18"], TODAY), 0);
});

test("waktuPingTiba: hanya hari ini, jam sudah lewat, dan ada jam", () => {
  assert.equal(waktuPingTiba(TODAY, "15:00", TODAY, "14:59"), false);
  assert.equal(waktuPingTiba(TODAY, "15:00", TODAY, "15:00"), true);
  assert.equal(waktuPingTiba(TODAY, "15:00:00", TODAY, "15:07"), true);
  assert.equal(waktuPingTiba("2026-12-22", "09:00", TODAY, "23:00"), false);
  assert.equal(waktuPingTiba(TODAY, null, TODAY, "23:00"), false);
  assert.equal(waktuPingTiba(null, "09:00", TODAY, "23:00"), false);
});

test("menitTelat menghitung selisih menit", () => {
  assert.equal(menitTelat("15:00", "15:07"), 7);
  assert.equal(menitTelat("09:30", "11:00"), 90);
});
