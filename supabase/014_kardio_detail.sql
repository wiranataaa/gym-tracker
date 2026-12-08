-- =====================================================================
-- Gym Tracker Nata — Migrasi 014
--  * Kardio treadmill: simpan incline (%) dan kecepatan (km/jam) per sesi, selain menit.
-- Aman dijalankan ulang. Cara pakai: Supabase → SQL Editor → New query → paste semua → Run.
-- =====================================================================

alter table workout_sessions add column if not exists cardio_incline_pct numeric(4,1)
  check (cardio_incline_pct is null or cardio_incline_pct between 0 and 30);
alter table workout_sessions add column if not exists cardio_speed_kmh numeric(4,1)
  check (cardio_speed_kmh is null or cardio_speed_kmh between 1 and 25);
