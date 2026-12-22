"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth.ts";
import { ambilPengaturanKunci, ambilRahasiaPin, catatPercobaanPin, simpanPengaturanKunci, simpanPin } from "@/lib/kunci/db.ts";
import { hapusBuka, setBuka } from "@/lib/kunci/cookie.ts";
import { cocokPin, hashPin, jedaSetelahGagal, pinValid } from "@/lib/kunci/pin.ts";
import { statusKunci } from "@/lib/kunci/status.ts";
import { PILIHAN_IDLE } from "@/lib/kunci/token.ts";

type Hasil = { ok: true } | { ok: false; error: string };
type HasilBuka = { ok: true } | { ok: false; error: string; /** detik yang harus ditunggu sebelum boleh mencoba lagi */ tunggu?: number };

/** Perubahan pengaturan kunci hanya boleh saat app sedang terbuka. */
async function wajibTerbuka(): Promise<string | null> {
  const s = await statusKunci();
  return s.terkunci ? "The app is locked. Unlock it first." : null;
}

const refresh = () => revalidatePath("/pengaturan");

const teksTunggu = (detik: number) => (detik >= 90 ? `${Math.ceil(detik / 60)} minutes` : `${detik} seconds`);

// ---------- Buka kunci ----------

export async function bukaDenganPasscode(pin: string): Promise<HasilBuka> {
  await requireOwner();
  if (!pinValid(pin)) return { ok: false, error: "That passcode isn’t right." };
  const [p, r] = await Promise.all([ambilPengaturanKunci(), ambilRahasiaPin()]);
  if (!r.hash) return { ok: false, error: "No passcode is set yet." };

  const sekarang = Date.now();
  if (r.terkunciSampai && r.terkunciSampai > sekarang) {
    const detik = Math.ceil((r.terkunciSampai - sekarang) / 1000);
    return { ok: false, error: `Too many tries. Wait ${teksTunggu(detik)}.`, tunggu: detik };
  }

  if (cocokPin(pin, r.hash)) {
    if (r.gagal > 0 || r.terkunciSampai) await catatPercobaanPin(0, null);
    await setBuka(p.idleMenit);
    return { ok: true };
  }

  const gagal = r.gagal + 1;
  const jeda = jedaSetelahGagal(gagal);
  await catatPercobaanPin(gagal, jeda > 0 ? sekarang + jeda : null);
  if (jeda > 0) return { ok: false, error: `Too many tries. Wait ${teksTunggu(Math.ceil(jeda / 1000))}.`, tunggu: Math.ceil(jeda / 1000) };
  return { ok: false, error: "That passcode isn’t right." };
}

// ---------- Pengaturan ----------

/** Buat atau ganti passcode. Sekaligus menyalakan kunci. */
export async function aturPasscodeApp(pin: string, ulang: string, idleMenit: number): Promise<Hasil> {
  await requireOwner();
  const terkunci = await wajibTerbuka();
  if (terkunci) return { ok: false, error: terkunci };
  if (!(PILIHAN_IDLE as readonly number[]).includes(idleMenit)) return { ok: false, error: "Invalid time" };
  if (!pinValid(pin)) return { ok: false, error: "Use 4 to 8 digits, numbers only." };
  if (pin !== ulang) return { ok: false, error: "The two passcodes don’t match." };
  const p = await ambilPengaturanKunci();
  if (!p.siap || !p.pinSiap) return { ok: false, error: "Run supabase/028_kunci_passcode.sql in Supabase first." };
  try {
    await simpanPin(hashPin(pin), pin.length, idleMenit);
  } catch (e) {
    console.error("Simpan passcode gagal:", e);
    return { ok: false, error: "Couldn’t save the passcode. Try again." };
  }
  await setBuka(idleMenit);
  refresh();
  return { ok: true };
}

/** Nyalakan atau matikan kunci, dan ubah waktu idle. Menyalakan butuh passcode yang sudah dibuat. */
export async function aturKunciApp(aktif: boolean, idleMenit: number): Promise<Hasil> {
  await requireOwner();
  const terkunci = await wajibTerbuka();
  if (terkunci) return { ok: false, error: terkunci };
  if (!(PILIHAN_IDLE as readonly number[]).includes(idleMenit)) return { ok: false, error: "Invalid time" };
  const p = await ambilPengaturanKunci();
  if (!p.siap || !p.pinSiap) return { ok: false, error: "Run supabase/028_kunci_passcode.sql in Supabase first." };
  if (aktif && !p.adaPin) return { ok: false, error: "Set a passcode first." };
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
