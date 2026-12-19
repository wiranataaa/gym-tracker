import { createHmac, timingSafeEqual } from "node:crypto";

// Cookie "terbuka" untuk kunci app: "<exp>.<idleMenit>.<tanda tangan>". Ditandatangani HMAC dengan
// kunci turunan dari rahasia server, jadi nggak bisa dipalsukan dari browser. exp = ms epoch.

export const COOKIE_BUKA = "dt_buka";
export const PILIHAN_IDLE = [1, 5, 15, 60] as const;

function tanda(isi: string, rahasia: string): string {
  return createHmac("sha256", `kunci-v1:${rahasia}`).update(isi).digest("base64url");
}

export function buatToken(exp: number, idleMenit: number, rahasia: string): string {
  const isi = `${exp}.${idleMenit}`;
  return `${isi}.${tanda(isi, rahasia)}`;
}

export type IsiToken = { exp: number; idleMenit: number };

/** Isi token kalau tanda tangannya benar (kedaluwarsa atau tidak dicek terpisah lewat `masihBerlaku`). */
export function bacaToken(nilai: string | undefined | null, rahasia: string): IsiToken | null {
  if (!nilai || !rahasia) return null;
  const bagian = nilai.split(".");
  if (bagian.length !== 3) return null;
  const [exp, idle, sig] = bagian;
  if (!/^\d{10,16}$/.test(exp) || !/^\d{1,3}$/.test(idle)) return null;
  const benar = Buffer.from(tanda(`${exp}.${idle}`, rahasia));
  const kiriman = Buffer.from(sig);
  if (benar.length !== kiriman.length || !timingSafeEqual(benar, kiriman)) return null;
  return { exp: Number(exp), idleMenit: Number(idle) };
}

export const masihBerlaku = (t: IsiToken | null, sekarang: number): t is IsiToken => !!t && t.exp > sekarang;
