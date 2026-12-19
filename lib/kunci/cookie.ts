import { cookies } from "next/headers";
import { buatToken, COOKIE_BUKA } from "./token.ts";
import { rahasiaKunci } from "./status.ts";

const opsi = (maxAge: number) => ({ httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge });

/** Tandai app terbuka selama `idleMenit` dari sekarang (dipanggil dari Server Action / route handler). */
export async function setBuka(idleMenit: number): Promise<void> {
  (await cookies()).set(COOKIE_BUKA, buatToken(Date.now() + idleMenit * 60_000, idleMenit, rahasiaKunci()), opsi(60 * 60 * 24 * 30));
}

export async function hapusBuka(): Promise<void> {
  (await cookies()).set(COOKIE_BUKA, "", opsi(0));
}
