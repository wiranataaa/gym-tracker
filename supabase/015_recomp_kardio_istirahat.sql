-- =====================================================================
-- Gym Tracker Nata — Migrasi 015
--  * Fase tujuan: 'bulk' (lean bulk) atau 'recomp' (jaga berat, lemak turun). Diubah di Settings.
--  * Kardio di hari istirahat (treadmill tanpa angkat beban), satu catatan per hari.
--  * Sekalian pindah ke recomp (permintaan Nata, 9 Des 2026).
-- Aman dijalankan ulang. Cara pakai: Supabase → SQL Editor → New query → paste semua → Run.
-- =====================================================================

alter table settings add column if not exists goal_phase text not null default 'bulk';
alter table settings drop constraint if exists settings_goal_phase_check;
alter table settings add constraint settings_goal_phase_check check (goal_phase in ('bulk', 'recomp'));

create table if not exists cardio_logs (
  id bigint generated always as identity primary key,
  log_date date not null unique,
  minutes int not null check (minutes between 1 and 240),
  incline_pct numeric(4,1) check (incline_pct is null or incline_pct between 0 and 30),
  speed_kmh numeric(4,1) check (speed_kmh is null or speed_kmh between 1 and 25),
  created_at timestamptz not null default now()
);
alter table cardio_logs enable row level security;
grant all on cardio_logs to service_role;
grant all on all sequences in schema public to service_role;

update settings set goal_phase = 'recomp' where id = 1;
