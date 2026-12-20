-- TIDAK DIPAKAI LAGI (20 Des 2026): pembagian per bulan dihapus dari app. Tabelnya boleh dibiarkan.
-- =====================================================================
-- Daily Tracker — Migrasi 027: jatah goal per bulan (dibagi setelah budget)
--  * fin_goal_plans: berapa sisa bulan itu yang direncanakan untuk tiap goal. Beda tiap bulan.
--  * Menggantikan angka tetap "Set aside each month" (kolom lama dibiarkan, tidak dipakai lagi).
-- Aman dijalankan ulang. Cara pakai: Supabase → SQL Editor → New query → paste semua → Run.
-- =====================================================================

create table if not exists fin_goal_plans (
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),   -- siklus bulan, sama seperti budget
  goal_id bigint not null references fin_goals(id) on delete cascade,
  amount_idr bigint not null check (amount_idr > 0),
  updated_at timestamptz not null default now(),
  primary key (month, goal_id)
);

alter table fin_goal_plans enable row level security;
grant all on fin_goal_plans to service_role;
