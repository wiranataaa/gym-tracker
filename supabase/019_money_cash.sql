-- =====================================================================
-- Gym Tracker Nata — Migrasi 019: dompet cash + stok cash bulanan + pos Self grooming
--  * Rekening "Cash" (dompet): bayar cash otomatis memotong dompet ini, bukan rekening bank
--  * fin_settings.cash_float_idr: target uang cash yang dipegang tiap bulan (diatur di app)
--  * Pos Self grooming (potong rambut, pomade, dll)
-- Aman dijalankan ulang. Cara pakai: Supabase → SQL Editor → New query → paste semua → Run.
-- =====================================================================

alter table fin_settings add column if not exists cash_float_idr bigint check (cash_float_idr is null or cash_float_idr >= 0);

insert into fin_accounts (name, kind, aliases, purpose, sort) values
  ('Cash', 'cash', '{cash,tunai,dompet,wallet}', 'daily', 8)
on conflict (name) do nothing;

insert into fin_categories (name, kind, icon, keywords, is_fixed, is_weekly, hint, sort, is_active) values
  ('Self grooming', 'expense', '✂️',
    '{"potong rambut",rambut,cukur,cukuran,barber,barbershop,haircut,pomade,"hair clay","hair powder",wax,parfum}', false, false,
    'grooming: haircut, pomade, hair products, barber', 5, true)
on conflict (kind, name) do update set
  icon = excluded.icon, keywords = excluded.keywords, hint = excluded.hint, sort = excluded.sort, is_active = true;

-- Urutan pos: Self grooming masuk di tengah
update fin_categories set sort = 6 where kind = 'expense' and name = 'Entertainment';
update fin_categories set sort = 7 where kind = 'expense' and name = 'Other needs';
update fin_categories set sort = 8 where kind = 'expense' and name = 'Unexpected';
