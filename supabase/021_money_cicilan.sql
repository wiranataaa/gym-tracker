-- =====================================================================
-- Gym Tracker Nata — Migrasi 021: rencana cicilan paylater
--  * fin_installments: satu baris per rencana cicilan.
--      - tx_id terisi: belanja paylater yang dicicil N bulan (jumlahnya ikut transaksinya;
--        kalau transaksinya dihapus, rencananya ikut terhapus)
--      - tx_id kosong: cicilan lama yang diinput manual (total = sisa yang belum dibayar)
--  * Jadwal per bulan dan sisa tagihan dihitung kode dari rencana + riwayat pembayaran.
-- Aman dijalankan ulang. Cara pakai: Supabase → SQL Editor → New query → paste semua → Run.
-- =====================================================================

create table if not exists fin_installments (
  id bigserial primary key,
  account_id bigint not null references fin_accounts(id) on delete cascade,
  tx_id bigint references fin_transactions(id) on delete cascade,
  note text not null default '',
  total_idr bigint not null default 0 check (total_idr >= 0),
  months smallint not null check (months between 1 and 36),
  first_due date not null,
  created_on date not null default (now() at time zone 'Asia/Jakarta')::date,
  created_at timestamptz not null default now(),
  unique (tx_id)
);

create index if not exists fin_installments_account_idx on fin_installments (account_id);

alter table fin_installments enable row level security;
grant all on fin_installments to service_role;
grant usage, select on sequence fin_installments_id_seq to service_role;
