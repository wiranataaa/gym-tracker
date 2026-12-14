-- =====================================================================
-- Gym Tracker Nata — Migrasi 023: rencana tabungan per bulan untuk tiap goal
--  * fin_goals.monthly_idr: berapa yang mau ditabung ke goal ini tiap siklus bulan.
--    Dihitung sebagai bagian dari "gaji − budget − tabungan = belum dijatah" di tab Budget.
-- Aman dijalankan ulang. Cara pakai: Supabase → SQL Editor → New query → paste semua → Run.
-- =====================================================================

alter table fin_goals add column if not exists monthly_idr bigint check (monthly_idr is null or monthly_idr >= 0);
