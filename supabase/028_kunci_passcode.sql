-- =====================================================================
-- Daily Tracker — Migrasi 028: Kunci app pakai passcode (menggantikan Face ID / passkey)
--  * pin_hash: passcode yang sudah di-hash (tidak pernah disimpan polos), format "salt:hash"
--  * pin_length: jumlah digit (supaya layar kunci bisa membuka otomatis begitu digit terakhir diketik)
--  * pin_failed / pin_locked_until: hitungan salah berturut-turut dan waktu tunggu setelah terlalu banyak salah
-- Aman dijalankan ulang. Cara pakai: Supabase → SQL Editor → New query → paste semua → Run.
-- =====================================================================

alter table app_lock add column if not exists pin_hash text;
alter table app_lock add column if not exists pin_length int check (pin_length is null or pin_length between 4 and 8);
alter table app_lock add column if not exists pin_failed int not null default 0;
alter table app_lock add column if not exists pin_locked_until timestamptz;
