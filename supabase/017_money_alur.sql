-- =====================================================================
-- Gym Tracker Nata — Migrasi 017: alur Money
--  * Fungsi rekening: daily / savings / emergency / other (buat misahin rekening harian, nabung, dana darurat)
--  * Cara bayar per transaksi: QRIS / transfer / debit / cash / other (di luar rekening sumber)
--  * Goal bisa ditempel ke rekening tempat uangnya disimpan
--  * Tanggal mulai pencatatan (25 Des 2026), dipakai buat nahan pengingat sebelum tanggal itu
-- Aman dijalankan ulang. Cara pakai: Supabase → SQL Editor → New query → paste semua → Run.
-- =====================================================================

alter table fin_accounts add column if not exists purpose text not null default 'other';
alter table fin_accounts drop constraint if exists fin_accounts_purpose_check;
alter table fin_accounts add constraint fin_accounts_purpose_check check (purpose in ('daily', 'savings', 'emergency', 'other'));
update fin_accounts set purpose = 'daily' where name = 'BCA' and purpose = 'other';

alter table fin_transactions add column if not exists payment_method text;
alter table fin_transactions drop constraint if exists fin_transactions_payment_method_check;
alter table fin_transactions add constraint fin_transactions_payment_method_check check (payment_method is null or payment_method in ('qris', 'transfer', 'debit', 'cash', 'other'));

alter table fin_goals add column if not exists account_id bigint references fin_accounts(id) on delete set null;

create table if not exists fin_settings (
  id int primary key default 1 check (id = 1),
  tracking_start date,
  updated_at timestamptz not null default now()
);
alter table fin_settings enable row level security;
grant all on fin_settings to service_role;
insert into fin_settings (id, tracking_start) values (1, '2026-12-25') on conflict (id) do nothing;
