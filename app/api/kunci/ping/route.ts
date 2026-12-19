import { cookies } from "next/headers";
import { hapusBuka, setBuka } from "@/lib/kunci/cookie.ts";
import { rahasiaKunci } from "@/lib/kunci/status.ts";
import { bacaToken, COOKIE_BUKA, masihBerlaku } from "@/lib/kunci/token.ts";

// Dipanggil app tiap kali Nata aktif memakainya: memperpanjang waktu terbuka. Hanya memperpanjang
// cookie yang masih berlaku; yang sudah kedaluwarsa ditolak (harus buka kunci lagi).
export async function POST() {
  const token = bacaToken((await cookies()).get(COOKIE_BUKA)?.value, rahasiaKunci());
  if (!masihBerlaku(token, Date.now())) {
    await hapusBuka();
    return new Response(null, { status: 401 });
  }
  await setBuka(token.idleMenit);
  return Response.json({ ok: true, idleMenit: token.idleMenit });
}
