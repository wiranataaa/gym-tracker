import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

// Passcode kunci app: 4-8 digit, disimpan sebagai hash scrypt ("salt:hash", hex). Semua logika murni
// ada di sini supaya bisa dites; baca/tulis database ada di db.ts.

export const PIN_MIN = 4;
export const PIN_MAX = 8;

export const pinValid = (pin: unknown): pin is string => typeof pin === "string" && new RegExp(`^\\d{${PIN_MIN},${PIN_MAX}}$`).test(pin);

export function hashPin(pin: string, salt: Buffer = randomBytes(16)): string {
  return `${salt.toString("hex")}:${scryptSync(pin, salt, 32).toString("hex")}`;
}

export function cocokPin(pin: string, simpanan: string | null | undefined): boolean {
  if (!simpanan) return false;
  const [salt, hash] = simpanan.split(":");
  if (!salt || !hash) return false;
  const benar = Buffer.from(hash, "hex");
  if (benar.length === 0) return false;
  const coba = scryptSync(pin, Buffer.from(salt, "hex"), benar.length);
  return coba.length === benar.length && timingSafeEqual(coba, benar);
}

/**
 * Berapa ms harus menunggu setelah `gagal` kali salah berturut-turut. Hanya tiap kelipatan 5 salah
 * yang kena jeda: 1 menit, lalu 5, 15, dan seterusnya 1 jam. Benar sekali = hitungan mulai dari nol.
 */
export function jedaSetelahGagal(gagal: number): number {
  if (gagal <= 0 || gagal % 5 !== 0) return 0;
  const menit = [1, 5, 15][gagal / 5 - 1] ?? 60;
  return menit * 60_000;
}
