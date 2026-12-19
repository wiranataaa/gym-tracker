import { baca } from "../catatan/db.ts";
import { db, must } from "../supabase.ts";

// Kunci app (passkey). Tabel dari SQL 026; kalau belum dijalankan, kunci dianggap mati.

export type Passkey = { id: number; credentialId: string; publicKey: string; counter: number; transports: string[]; name: string; createdAt: string; lastUsedAt: string | null };
type Row = { id: number; credential_id: string; public_key: string; counter: number; transports: string[]; name: string; created_at: string; last_used_at: string | null };
const toPasskey = (r: Row): Passkey => ({ id: r.id, credentialId: r.credential_id, publicKey: r.public_key, counter: Number(r.counter), transports: r.transports ?? [], name: r.name, createdAt: r.created_at, lastUsedAt: r.last_used_at });

export type PengaturanKunci = { siap: boolean; aktif: boolean; idleMenit: number };

export async function ambilPengaturanKunci(): Promise<PengaturanKunci> {
  return baca<PengaturanKunci>(async () => {
    const r = must(await db().from("app_lock").select("enabled,idle_minutes").eq("id", 1).maybeSingle()) as { enabled: boolean; idle_minutes: number } | null;
    return { siap: true, aktif: r?.enabled ?? false, idleMenit: r?.idle_minutes ?? 5 };
  }, { siap: false, aktif: false, idleMenit: 5 });
}

export async function simpanPengaturanKunci(aktif: boolean, idleMenit: number): Promise<void> {
  must(await db().from("app_lock").upsert({ id: 1, enabled: aktif, idle_minutes: idleMenit }, { onConflict: "id" }));
}

export async function listPasskey(): Promise<Passkey[]> {
  return baca(async () => {
    const rows = must(await db().from("passkeys").select("*").order("created_at")) as Row[];
    return rows.map(toPasskey);
  }, []);
}

export async function tambahPasskey(p: { credentialId: string; publicKey: string; counter: number; transports: string[]; name: string }): Promise<void> {
  must(await db().from("passkeys").insert({ credential_id: p.credentialId, public_key: p.publicKey, counter: p.counter, transports: p.transports, name: p.name.trim().slice(0, 60) || "My phone" }));
}

export async function catatPakaiPasskey(credentialId: string, counter: number): Promise<void> {
  await db().from("passkeys").update({ counter, last_used_at: new Date().toISOString() }).eq("credential_id", credentialId);
}

export async function hapusPasskey(id: number): Promise<void> {
  must(await db().from("passkeys").delete().eq("id", id));
}
