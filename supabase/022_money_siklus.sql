-- =====================================================================
-- Gym Tracker Nata — Migrasi 022: siklus bulan budget + gaji bulanan
--  * fin_settings.cycle_start_day: "bulan" budget mulai di tanggal ini (1 = bulan kalender,
--    25 = tanggal gajian: siklus Des = 25 Des sampai 24 Jan)
--  * fin_settings.monthly_income_idr: gaji bulanan yang diharapkan, buat merencanakan budget
--    sebelum gaji masuk
-- Aman dijalankan ulang. Cara pakai: Supabase → SQL Editor → New query → paste semua → Run.
-- =====================================================================

alter table fin_settings add column if not exists cycle_start_day smallint check (cycle_start_day is null or cycle_start_day between 1 and 28);
alter table fin_settings add column if not exists monthly_income_idr bigint check (monthly_income_idr is null or monthly_income_idr >= 0);
