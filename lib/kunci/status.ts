import { cache } from "react";
import { cookies } from "next/headers";
import { ambilPengaturanKunci } from "./db.ts";
import { bacaToken, COOKIE_BUKA, masihBerlaku } from "./token.ts";

export const rahasiaKunci = () => process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

export type StatusKunci = { aktif: boolean; terkunci: boolean; idleMenit: number; sisaMs: number; panjangPin: number };

/**
 * Status kunci untuk request ini (dihitung sekali per request). Kunci hanya berlaku kalau sudah nyala DAN
 * passcode sudah dibuat; selain itu tidak pernah terkunci.
 */
export const statusKunci = cache(async (): Promise<StatusKunci> => {
  const p = await ambilPengaturanKunci();
  if (!p.siap || !p.pinSiap || !p.aktif || !p.adaPin) return { aktif: false, terkunci: false, idleMenit: p.idleMenit, sisaMs: 0, panjangPin: p.panjangPin };
  const token = bacaToken((await cookies()).get(COOKIE_BUKA)?.value, rahasiaKunci());
  const sekarang = Date.now();
  const buka = masihBerlaku(token, sekarang);
  return { aktif: true, terkunci: !buka, idleMenit: p.idleMenit, sisaMs: buka ? token.exp - sekarang : 0, panjangPin: p.panjangPin };
});
