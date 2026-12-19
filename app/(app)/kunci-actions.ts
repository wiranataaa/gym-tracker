"use server";

import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from "@simplewebauthn/server";
import type { AuthenticationResponseJSON, PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON, RegistrationResponseJSON } from "@simplewebauthn/server";
import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth.ts";
import { ambilPengaturanKunci, catatPakaiPasskey, hapusPasskey, listPasskey, simpanPengaturanKunci, tambahPasskey } from "@/lib/kunci/db.ts";
import { hapusBuka, setBuka } from "@/lib/kunci/cookie.ts";
import { statusKunci } from "@/lib/kunci/status.ts";
import { PILIHAN_IDLE } from "@/lib/kunci/token.ts";

type Hasil<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const COOKIE_TANTANGAN = "dt_tantangan";

async function asalRp(): Promise<{ rpID: string; origin: string }> {
  const h = await headers();
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0].trim();
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return { rpID: host.replace(/:\d+$/, ""), origin: `${proto}://${host}` };
}

async function simpanTantangan(tantangan: string) {
  (await cookies()).set(COOKIE_TANTANGAN, tantangan, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 300 });
}
async function ambilTantangan(): Promise<string | null> {
  const store = await cookies();
  const t = store.get(COOKIE_TANTANGAN)?.value ?? null;
  store.set(COOKIE_TANTANGAN, "", { path: "/", maxAge: 0 });
  return t;
}

/** Perubahan pengaturan kunci hanya boleh saat app sedang terbuka. */
async function wajibTerbuka(): Promise<string | null> {
  const s = await statusKunci();
  return s.terkunci ? "The app is locked. Unlock it first." : null;
}

const refresh = () => revalidatePath("/pengaturan");

// ---------- Daftarkan HP ----------

export async function opsiDaftarKunci(): Promise<Hasil<{ opsi: PublicKeyCredentialCreationOptionsJSON }>> {
  await requireOwner();
  const terkunci = await wajibTerbuka();
  if (terkunci) return { ok: false, error: terkunci };
  const { rpID } = await asalRp();
  const ada = await listPasskey();
  const opsi = await generateRegistrationOptions({
    rpName: "Daily Tracker",
    rpID,
    userName: "owner",
    userID: new TextEncoder().encode("daily-tracker-owner"),
    attestationType: "none",
    excludeCredentials: ada.map((p) => ({ id: p.credentialId, transports: p.transports as never })),
    authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "preferred" },
  });
  await simpanTantangan(opsi.challenge);
  return { ok: true, opsi };
}

export async function selesaiDaftarKunci(respons: RegistrationResponseJSON, nama: string): Promise<Hasil> {
  await requireOwner();
  const terkunci = await wajibTerbuka();
  if (terkunci) return { ok: false, error: terkunci };
  const tantangan = await ambilTantangan();
  if (!tantangan) return { ok: false, error: "That took too long. Try again." };
  const { rpID, origin } = await asalRp();
  try {
    const v = await verifyRegistrationResponse({ response: respons, expectedChallenge: tantangan, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true });
    if (!v.verified || !v.registrationInfo) return { ok: false, error: "Couldn’t verify this phone. Try again." };
    const c = v.registrationInfo.credential;
    await tambahPasskey({ credentialId: c.id, publicKey: Buffer.from(c.publicKey).toString("base64url"), counter: c.counter, transports: c.transports ?? [], name: nama || "My phone" });
  } catch (e) {
    console.error("Daftar passkey gagal:", e);
    return { ok: false, error: "Couldn’t register this phone. Try again." };
  }
  refresh();
  return { ok: true };
}

// ---------- Buka kunci ----------

export async function opsiBukaKunci(): Promise<Hasil<{ opsi: PublicKeyCredentialRequestOptionsJSON }>> {
  await requireOwner();
  const ada = await listPasskey();
  if (ada.length === 0) return { ok: false, error: "No phone is registered yet." };
  const { rpID } = await asalRp();
  const opsi = await generateAuthenticationOptions({ rpID, userVerification: "required", allowCredentials: ada.map((p) => ({ id: p.credentialId, transports: p.transports as never })) });
  await simpanTantangan(opsi.challenge);
  return { ok: true, opsi };
}

export async function verifikasiBukaKunci(respons: AuthenticationResponseJSON): Promise<Hasil> {
  await requireOwner();
  const tantangan = await ambilTantangan();
  if (!tantangan) return { ok: false, error: "That took too long. Try again." };
  const kunci = (await listPasskey()).find((p) => p.credentialId === respons.id);
  if (!kunci) return { ok: false, error: "This phone isn’t registered." };
  const { rpID, origin } = await asalRp();
  try {
    const v = await verifyAuthenticationResponse({
      response: respons,
      expectedChallenge: tantangan,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
      credential: { id: kunci.credentialId, publicKey: Buffer.from(kunci.publicKey, "base64url"), counter: kunci.counter, transports: kunci.transports as never },
    });
    if (!v.verified) return { ok: false, error: "Couldn’t verify. Try again." };
    await catatPakaiPasskey(kunci.credentialId, Math.max(kunci.counter, v.authenticationInfo.newCounter));
  } catch (e) {
    console.error("Buka kunci gagal:", e);
    return { ok: false, error: "Couldn’t verify. Try again." };
  }
  const p = await ambilPengaturanKunci();
  await setBuka(p.idleMenit);
  return { ok: true };
}

// ---------- Pengaturan ----------

export async function aturKunciApp(aktif: boolean, idleMenit: number): Promise<Hasil> {
  await requireOwner();
  const terkunci = await wajibTerbuka();
  if (terkunci) return { ok: false, error: terkunci };
  if (!(PILIHAN_IDLE as readonly number[]).includes(idleMenit)) return { ok: false, error: "Invalid time" };
  const p = await ambilPengaturanKunci();
  if (!p.siap) return { ok: false, error: "Run supabase/026_kunci.sql in Supabase first." };
  if (aktif && (await listPasskey()).length === 0) return { ok: false, error: "Register this phone first, then turn the lock on." };
  await simpanPengaturanKunci(aktif, idleMenit);
  if (aktif) await setBuka(idleMenit);
  else await hapusBuka();
  refresh();
  return { ok: true };
}

export async function kunciSekarang(): Promise<Hasil> {
  await requireOwner();
  await hapusBuka();
  return { ok: true };
}

export async function hapusKunciPhone(id: number): Promise<Hasil> {
  await requireOwner();
  const terkunci = await wajibTerbuka();
  if (terkunci) return { ok: false, error: terkunci };
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: "Invalid data" };
  const [p, daftar] = await Promise.all([ambilPengaturanKunci(), listPasskey()]);
  if (p.aktif && daftar.length <= 1) return { ok: false, error: "Turn the lock off before removing your last phone." };
  await hapusPasskey(id);
  refresh();
  return { ok: true };
}
