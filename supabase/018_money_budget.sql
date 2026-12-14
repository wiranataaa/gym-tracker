-- =====================================================================
-- Gym Tracker Nata — Migrasi 018: budget per pos per bulan + ringkasan AI Money
--  * fin_budgets: budget tiap pos untuk satu bulan (kalau bulan baru belum diisi,
--    angka bulan sebelumnya otomatis dipakai terus sampai diganti)
--  * fin_categories: penanda pos tetap (is_fixed), pos mingguan (is_weekly), dan petunjuk buat AI baca struk
--  * Pos pengeluaran disamakan dengan daftar Nata: Family support, Rent (kos), Daily food,
--    Household, Entertainment, Other needs, Unexpected
--  * fin_summaries: ringkasan AI mingguan/bulanan yang sudah dibuat (biar bisa dibaca lagi tanpa bayar AI)
-- Aman dijalankan ulang. Cara pakai: Supabase → SQL Editor → New query → paste semua → Run.
-- =====================================================================

alter table fin_categories add column if not exists is_fixed boolean not null default false;
alter table fin_categories add column if not exists is_weekly boolean not null default false;
alter table fin_categories add column if not exists hint text not null default '';

create table if not exists fin_budgets (
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),            -- 'YYYY-MM'
  category_id bigint not null references fin_categories(id) on delete cascade,
  amount_idr bigint not null check (amount_idr >= 0),                        -- 0 = sengaja tanpa budget mulai bulan ini
  updated_at timestamptz not null default now(),
  primary key (month, category_id)
);

create table if not exists fin_summaries (
  kind text not null check (kind in ('week', 'month')),
  period text not null,                          -- week: tanggal Senin 'YYYY-MM-DD' · month: 'YYYY-MM'
  content text not null,
  ai_written boolean not null default true,      -- false = cadangan dari kode (AI lagi gagal)
  raw jsonb,                                     -- angka hasil hitungan yang dikirim ke AI
  created_at timestamptz not null default now(),
  primary key (kind, period)
);

alter table fin_budgets enable row level security;
alter table fin_summaries enable row level security;
grant all on fin_budgets, fin_summaries to service_role;

-- ---------- Pos pengeluaran Nata ----------
insert into fin_categories (name, kind, icon, keywords, is_fixed, is_weekly, hint, sort, is_active) values
  ('Family support', 'expense', '👨‍👩‍👦',
    '{ortu,"orang tua",orangtua,mama,mamah,mami,papa,papah,ibu,bapak,"transfer ortu","kirim ortu"}', true, false,
    'money sent to family each month', 1, true),
  ('Rent (kos)', 'expense', '🏠',
    '{kos,kost,sewa,"uang kos","bayar kos","bulanan kos"}', true, false,
    'monthly boarding house (kos) rent', 2, true),
  ('Daily food', 'expense', '🍚',
    '{makan,warteg,nasi,padang,ayam,sarapan,lunch,dinner,"makan siang","makan malam",gofood,grabfood,shopeefood,bakso,mie,soto,sate,gorengan,geprek,martabak,roti,burger,pizza,kfc,mcd,telur,sayur,lauk}', false, false,
    'regular meals: breakfast, lunch, dinner, food delivery, ingredients', 3, true),
  ('Household', 'expense', '🧼',
    '{sabun,detergen,deterjen,sampo,shampoo,odol,"pasta gigi","sabun cuci muka",skincare,facial,pembersih,pewangi,pelembut,tisu,galon,"sikat gigi",laundry,listrik,token,indomaret,alfamart,minimarket,supermarket,belanja}', false, false,
    'toiletries and home supplies: soap, face wash, detergent, tissue, minimarket runs', 4, true),
  ('Entertainment', 'expense', '🎬',
    '{date,ngedate,dating,nonton,bioskop,kopi,coffee,latte,cafe,kafe,boba,jajan,buah,dessert,"es krim",karaoke,game,steam,playstation,konser,topup,"top up",jalan}', false, true,
    'weekly fun money: dates, coffee, fruit, snacks, movies', 5, true),
  ('Other needs', 'expense', '📦',
    '{claude,anthropic,elevenlabs,"eleven labs",eleven,netflix,spotify,youtube,"youtube premium",icloud,subscription,langganan,chatgpt,canva,servis,service,"service motor",oli,bensin,pertalite,pertamax,kuota,internet,wifi,pulsa,"paket data",telkomsel,indosat,xl,indihome,biznet,gym,whey,creatine,suplemen,fithub,parkir,tol}', false, false,
    'other needs and subscriptions: Claude, ElevenLabs credit, YouTube Premium, motorbike service, internet data, fuel, gym, supplements', 6, true),
  ('Unexpected', 'expense', '🚑',
    '{obat,dokter,apotek,klinik,"rumah sakit",baju,sepatu,celana,kaos,jaket,darurat}', false, false,
    'unplanned: medicine when sick, clothes when needed, emergencies', 7, true)
on conflict (kind, name) do update set
  icon = excluded.icon, keywords = excluded.keywords, is_fixed = excluded.is_fixed, is_weekly = excluded.is_weekly,
  hint = excluded.hint, sort = excluded.sort, is_active = true;

-- Pos lama yang tumpang tindih disembunyikan (kalau sudah ada transaksinya, dibiarkan aktif supaya riwayat tetap rapi)
update fin_categories set is_active = false
where kind = 'expense'
  and name in ('Food', 'Groceries', 'Transport', 'Rent & utilities', 'Bills & data', 'Subscriptions', 'Gym & health',
               'Shopping', 'Travel', 'Social & gifts', 'Personal care', 'Education', 'Fees & interest')
  and not exists (select 1 from fin_transactions t where t.category_id = fin_categories.id);

-- Ingatan kategori yang menunjuk ke pos tersembunyi dibuang
delete from fin_learned where category_id in (select id from fin_categories where is_active = false);
