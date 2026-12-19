-- =====================================================================
-- Daily Tracker — Migrasi 024: Notes (catatan, jurnal, pengingat)
--  * notes: catatan cepat (note / idea / quote), tag otomatis dari #kata
--  * journal_entries: jurnal harian (mood, highlight, syukur, tulisan bebas, fokus besok)
--  * reminders + reminder_log: pengingat bertanggal, dikirim lewat Telegram (H-1, hari-H, dst)
--  * notes_settings: pengaturan kecil (pengingat jurnal malam)
-- Aman dijalankan ulang. Cara pakai: Supabase → SQL Editor → New query → paste semua → Run.
-- =====================================================================

create table if not exists notes (
  id bigint generated always as identity primary key,
  kind text not null default 'note' check (kind in ('note', 'idea', 'quote')),
  body text not null check (char_length(body) between 1 and 5000),
  tags text[] not null default '{}',               -- diambil otomatis dari #tag di isi catatan
  pinned boolean not null default false,
  archived boolean not null default false,
  source text not null default 'app' check (source in ('app', 'telegram')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_notes_list on notes (archived, pinned desc, created_at desc);
create index if not exists idx_notes_tags on notes using gin (tags);

create table if not exists journal_entries (
  id bigint generated always as identity primary key,
  entry_date date not null unique,                 -- tanggal WIB, satu jurnal per hari
  mood smallint check (mood between 1 and 5),
  highlight text not null default '',              -- hal terbaik hari ini
  grateful text not null default '',               -- yang disyukuri
  body text not null default '',                   -- tulisan bebas
  tomorrow text not null default '',               -- fokus besok
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists reminders (
  id bigint generated always as identity primary key,
  title text not null check (char_length(title) between 1 and 200),
  note text not null default '',
  remind_date date not null,                       -- tanggal kejadian / deadline
  remind_time time,                                -- jam (opsional, hanya ditampilkan di pesan)
  repeat text not null default 'none' check (repeat in ('none', 'weekly', 'monthly', 'yearly')),
  alerts int[] not null default '{1,0}',           -- berapa hari sebelumnya diingatkan (0 = hari-H, 1 = H-1, ...)
  is_done boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_reminders_date on reminders (is_done, remind_date);

-- Catatan pengingat yang sudah terkirim, supaya tidak dobel dan bisa menyusul kalau cron terlewat
create table if not exists reminder_log (
  reminder_id bigint not null references reminders(id) on delete cascade,
  occurrence date not null,                        -- tanggal kejadian yang diingatkan
  alert_days int not null,                         -- -1 = pemberitahuan "terlewat"
  sent_at timestamptz not null default now(),
  primary key (reminder_id, occurrence, alert_days)
);

create table if not exists notes_settings (
  id int primary key default 1 check (id = 1),
  journal_nudge boolean not null default true      -- kirim colekan jurnal di malam hari kalau belum menulis
);
insert into notes_settings (id) values (1) on conflict do nothing;

-- Akses server (sama seperti tabel lain)
alter table notes enable row level security;
alter table journal_entries enable row level security;
alter table reminders enable row level security;
alter table reminder_log enable row level security;
alter table notes_settings enable row level security;
grant all on notes, journal_entries, reminders, reminder_log, notes_settings to service_role;
grant all on all sequences in schema public to service_role;
