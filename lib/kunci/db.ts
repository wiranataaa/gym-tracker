import { db } from "../supabase.ts";

// Kunci app (passcode). Kolom passcode dari SQL 028; kalau belum dijalankan, kunci dianggap mati
// (supaya tidak ada layar kunci yang tidak bisa dibuka).

export type PengaturanKunci = {
  /** tabel app_lock ada (SQL 026) */
  siap: boolean;
  /** kolom passcode ada (SQL 028) */
  pinSiap: boolean;
  aktif: boolean;
  idleMenit: number;
  adaPin: boolean;
  panjangPin: number;
};

const KOSONG: PengaturanKunci = { siap: false, pinSiap: false, aktif: false, idleMenit: 5, adaPin: false, panjangPin: 0 };

export async function ambilPengaturanKunci(): Promise<PengaturanKunci> {
  const penuh = await db().from("app_lock").select("enabled,idle_minutes,pin_hash,pin_length").eq("id", 1).maybeSingle();
  if (!penuh.error) {
    const r = penuh.data as { enabled: boolean; idle_minutes: number; pin_hash: string | null; pin_length: number | null } | null;
    return { siap: true, pinSiap: true, aktif: r?.enabled ?? false, idleMenit: r?.idle_minutes ?? 5, adaPin: !!r?.pin_hash, panjangPin: r?.pin_length ?? 0 };
  }
  // SQL 028 belum dijalankan: baca kolom lama saja
  const lama = await db().from("app_lock").select("enabled,idle_minutes").eq("id", 1).maybeSingle();
  if (lama.error) return KOSONG;
  const r = lama.data as { enabled: boolean; idle_minutes: number } | null;
  return { ...KOSONG, siap: true, aktif: r?.enabled ?? false, idleMenit: r?.idle_minutes ?? 5 };
}

export async function simpanPengaturanKunci(aktif: boolean, idleMenit: number): Promise<void> {
  const { error } = await db().from("app_lock").upsert({ id: 1, enabled: aktif, idle_minutes: idleMenit }, { onConflict: "id" });
  if (error) throw error;
}

export type RahasiaPin = { hash: string | null; gagal: number; terkunciSampai: number | null };

/** Hash passcode dan hitungan salah. Hanya dipakai di server. */
export async function ambilRahasiaPin(): Promise<RahasiaPin> {
  const { data, error } = await db().from("app_lock").select("pin_hash,pin_failed,pin_locked_until").eq("id", 1).maybeSingle();
  if (error || !data) return { hash: null, gagal: 0, terkunciSampai: null };
  const r = data as { pin_hash: string | null; pin_failed: number | null; pin_locked_until: string | null };
  return { hash: r.pin_hash, gagal: r.pin_failed ?? 0, terkunciSampai: r.pin_locked_until ? new Date(r.pin_locked_until).getTime() : null };
}

/** Passcode baru: sekaligus menyalakan kunci dan mengosongkan hitungan salah. */
export async function simpanPin(hash: string, panjang: number, idleMenit: number): Promise<void> {
  const { error } = await db()
    .from("app_lock")
    .upsert({ id: 1, enabled: true, idle_minutes: idleMenit, pin_hash: hash, pin_length: panjang, pin_failed: 0, pin_locked_until: null }, { onConflict: "id" });
  if (error) throw error;
}

export async function catatPercobaanPin(gagal: number, terkunciSampai: number | null): Promise<void> {
  await db()
    .from("app_lock")
    .update({ pin_failed: gagal, pin_locked_until: terkunciSampai ? new Date(terkunciSampai).toISOString() : null })
    .eq("id", 1);
}
