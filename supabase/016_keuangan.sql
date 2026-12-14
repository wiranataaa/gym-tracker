-- =====================================================================
-- Gym Tracker Nata — Migrasi 016: catatan keuangan (Money)
--  * Rekening (bank) dan paylater (utang) dengan saldo awal
--  * Kategori + kata kunci buat nebak kategori dari teks ("warteg" -> Food)
--  * Transaksi: pengeluaran, pemasukan, transfer (termasuk bayar paylater)
--  * Goals tabungan (dana darurat, MacBook, dll) + setoran per goal
--  * Ingatan kategori (kalau kategori dikoreksi, lain kali dipakai)
-- Aman dijalankan ulang. Cara pakai: Supabase → SQL Editor → New query → paste semua → Run.
-- =====================================================================

create table if not exists fin_accounts (
  id bigint generated always as identity primary key,
  name text not null unique,
  kind text not null default 'bank' check (kind in ('bank', 'paylater', 'cash')),
  aliases text[] not null default '{}',           -- cara nyebut di chat: bca, gopay later, dst (huruf kecil)
  opening_idr bigint not null default 0,          -- bank: saldo awal · paylater: utang awal
  is_default boolean not null default false,      -- dipakai kalau akun nggak disebut
  is_active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists fin_categories (
  id bigint generated always as identity primary key,
  name text not null,
  kind text not null check (kind in ('expense', 'income')),
  icon text not null default '🧾',
  keywords text[] not null default '{}',          -- kata kunci penebak kategori (huruf kecil)
  budget_idr bigint check (budget_idr is null or budget_idr > 0),   -- budget bulanan (pengeluaran saja)
  is_active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  unique (kind, name)
);

create table if not exists fin_transactions (
  id bigint generated always as identity primary key,
  tx_date date not null,                          -- tanggal WIB, diisi kode
  type text not null check (type in ('expense', 'income', 'transfer')),
  amount_idr bigint not null check (amount_idr > 0 and amount_idr <= 100000000000),
  account_id bigint not null references fin_accounts(id),   -- sumber (pengeluaran/transfer) atau tujuan (pemasukan)
  to_account_id bigint references fin_accounts(id),         -- tujuan transfer
  category_id bigint references fin_categories(id) on delete set null,
  note text,
  source text not null default 'teks' check (source in ('teks', 'foto', 'web')),
  photo_path text,
  status text not null default 'tersimpan' check (status in ('draft', 'tersimpan')),
  ai_raw jsonb,
  created_at timestamptz not null default now(),
  check ((type = 'transfer') = (to_account_id is not null)),
  check (to_account_id is null or to_account_id <> account_id)
);
create index if not exists idx_fin_tx_date on fin_transactions (tx_date desc, id desc);
create index if not exists idx_fin_tx_account on fin_transactions (account_id);
create index if not exists idx_fin_tx_to on fin_transactions (to_account_id);

create table if not exists fin_goals (
  id bigint generated always as identity primary key,
  name text not null,
  icon text not null default '🎯',
  target_idr bigint not null check (target_idr > 0),
  deadline date,
  priority int not null default 0,                -- kecil = lebih dulu
  is_done boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists fin_goal_entries (
  id bigint generated always as identity primary key,
  goal_id bigint not null references fin_goals(id) on delete cascade,
  amount_idr bigint not null check (amount_idr <> 0),       -- negatif = ambil dari goal
  entry_date date not null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists idx_fin_goal_entries_goal on fin_goal_entries (goal_id);

create table if not exists fin_learned (
  term text primary key,                          -- catatan yang sudah dikoreksi (huruf kecil)
  category_id bigint not null references fin_categories(id) on delete cascade,
  updated_at timestamptz not null default now()
);

alter table fin_accounts enable row level security;
alter table fin_categories enable row level security;
alter table fin_transactions enable row level security;
alter table fin_goals enable row level security;
alter table fin_goal_entries enable row level security;
alter table fin_learned enable row level security;
grant all on fin_accounts, fin_categories, fin_transactions, fin_goals, fin_goal_entries, fin_learned to service_role;
grant all on all sequences in schema public to service_role;

-- ---------- Isi awal ----------
-- Saldo awal sengaja 0: atur sendiri di app (Money → Accounts) atau bot (/balance bca 3.5jt).
insert into fin_accounts (name, kind, aliases, is_default, sort) values
  ('BCA', 'bank', '{bca}', true, 1),
  ('OCBC', 'bank', '{ocbc}', false, 2),
  ('SeaBank', 'bank', '{seabank,sea}', false, 3),
  ('Jenius', 'bank', '{jenius}', false, 4),
  ('GoPay Later', 'paylater', '{"gopay later",gopaylater,gpl,gopay}', false, 5),
  ('ShopeePayLater', 'paylater', '{shopeepaylater,"shopee paylater",spaylater,spay,spl}', false, 6),
  ('TikTok PayLater', 'paylater', '{"tiktok paylater",tiktokpaylater,tpl,"tt paylater"}', false, 7)
on conflict (name) do nothing;

insert into fin_categories (name, kind, icon, keywords, sort) values
  ('Food', 'expense', '🍜', '{makan,warteg,nasi,padang,ayam,kopi,jajan,sarapan,lunch,dinner,gofood,grabfood,shopeefood,bakso,mie,minum,boba,snack,sate,soto,gorengan,geprek,martabak,es,roti,burger,pizza,kfc,mcd}', 1),
  ('Groceries', 'expense', '🛒', '{indomaret,alfamart,supermarket,sayur,telur,galon,belanja,minimarket,superindo}', 2),
  ('Transport', 'expense', '🚗', '{bensin,pertalite,pertamax,gojek,grab,ojol,parkir,tol,krl,transjakarta,mrt,busway,ongkos,maxim,tiket krl,commuter}', 3),
  ('Rent & utilities', 'expense', '🏠', '{kos,kost,sewa,listrik,token,air,pdam,laundry}', 4),
  ('Bills & data', 'expense', '📶', '{pulsa,kuota,internet,wifi,tagihan,telkomsel,indosat,xl,biznet,indihome}', 5),
  ('Subscriptions', 'expense', '🔁', '{claude,anthropic,netflix,spotify,youtube,icloud,subscription,langganan,chatgpt,disney,vidio,canva}', 6),
  ('Gym & health', 'expense', '💪', '{gym,whey,creatine,suplemen,vitamin,obat,dokter,apotek,fithub,klinik,rumah sakit,cardio}', 7),
  ('Shopping', 'expense', '🛍️', '{shopee,tokopedia,tiktok shop,baju,sepatu,celana,kaos,lazada,tas,jam,elektronik}', 8),
  ('Entertainment', 'expense', '🎬', '{nonton,bioskop,game,steam,playstation,karaoke,konser,topup}', 9),
  ('Travel', 'expense', '✈️', '{tiket,pesawat,hotel,traveloka,kereta,liburan,tiket.com,airbnb,villa}', 10),
  ('Social & gifts', 'expense', '🎁', '{kado,traktir,patungan,arisan,sedekah,zakat,donasi,hadiah,ultah,nikahan,amplop}', 11),
  ('Personal care', 'expense', '💈', '{cukur,barber,haircut,skincare,sabun,shampoo,parfum,facial}', 12),
  ('Education', 'expense', '📚', '{buku,kursus,udemy,kelas,seminar,les}', 13),
  ('Fees & interest', 'expense', '💸', '{bunga,denda,admin,biaya admin,cicilan}', 14),
  ('Salary', 'income', '💰', '{gaji,salary,payroll}', 1),
  ('Other income', 'income', '➕', '{bonus,thr,cashback,refund,freelance,jual,hadiah}', 2)
on conflict (kind, name) do nothing;
