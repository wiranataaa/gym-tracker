-- =====================================================================
-- Gym Tracker Nata — Migrasi 020: tanggal jatuh tempo paylater + paylater Traveloka
--  * fin_accounts.due_day: tanggal jatuh tempo bulanan (1-31). Diisi lewat app (Accounts → Set).
--  * Rekening paylater "Traveloka Paylater"
-- Aman dijalankan ulang. Cara pakai: Supabase → SQL Editor → New query → paste semua → Run.
-- =====================================================================

alter table fin_accounts add column if not exists due_day smallint check (due_day is null or due_day between 1 and 31);

insert into fin_accounts (name, kind, aliases, purpose, sort) values
  ('Traveloka Paylater', 'paylater', '{traveloka,"traveloka paylater","tvlk paylater"}', 'other', 9)
on conflict (name) do nothing;
