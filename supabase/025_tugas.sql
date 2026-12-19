-- =====================================================================
-- Daily Tracker — Migrasi 025: Tasks (to-do)
--  * tasks: tugas dengan prioritas, tenggat (tanggal + jam opsional), selesai/belum
--  * Pengingat jam persis memakai kolom ping_for (tenggat yang sudah di-ping), dan
--    reminder_log (alert_days = -2) untuk pengingat di tabel reminders.
-- Aman dijalankan ulang. Cara pakai: Supabase → SQL Editor → New query → paste semua → Run.
-- =====================================================================

create table if not exists tasks (
  id bigint generated always as identity primary key,
  title text not null check (char_length(title) between 1 and 200),
  note text not null default '',
  priority text not null default 'normal' check (priority in ('normal', 'high')),
  due_date date,                                   -- tenggat (boleh kosong = tanpa tanggal)
  due_time time,                                   -- jam tenggat (opsional, dipakai untuk ping tepat waktu)
  is_done boolean not null default false,
  done_at timestamptz,
  ping_for text,                                   -- "YYYY-MM-DD HH:MM" terakhir yang sudah di-ping (anti dobel)
  source text not null default 'app' check (source in ('app', 'telegram')),
  created_at timestamptz not null default now()
);
create index if not exists idx_tasks_open on tasks (is_done, due_date);

alter table tasks enable row level security;
grant all on tasks to service_role;
grant all on all sequences in schema public to service_role;
