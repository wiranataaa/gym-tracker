-- =====================================================================
-- Daily Tracker — Migrasi 026: Kunci app (Face ID / sidik jari lewat passkey)
--  * passkeys: kunci publik tiap HP yang didaftarkan (kunci privat tetap di HP, tidak pernah dikirim)
--  * app_lock: kunci nyala/mati dan berapa menit idle sebelum terkunci lagi
-- Aman dijalankan ulang. Cara pakai: Supabase → SQL Editor → New query → paste semua → Run.
-- =====================================================================

create table if not exists passkeys (
  id bigint generated always as identity primary key,
  credential_id text not null unique,              -- id kredensial (base64url)
  public_key text not null,                        -- kunci publik (base64url)
  counter bigint not null default 0,
  transports text[] not null default '{}',
  name text not null default 'My phone' check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

create table if not exists app_lock (
  id int primary key default 1 check (id = 1),
  enabled boolean not null default false,
  idle_minutes int not null default 5 check (idle_minutes in (1, 5, 15, 60))
);
insert into app_lock (id) values (1) on conflict do nothing;

alter table passkeys enable row level security;
alter table app_lock enable row level security;
grant all on passkeys, app_lock to service_role;
grant all on all sequences in schema public to service_role;
