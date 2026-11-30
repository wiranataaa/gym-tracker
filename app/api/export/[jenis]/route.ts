import { isOwnerEmail, supabaseAuth } from "@/lib/auth.ts";
import { buatExport, JENIS_VALID, NAMA_FILE, type JenisExport } from "@/lib/export/data.ts";
import { todayWIB } from "@/lib/time.ts";

export const maxDuration = 30;

// Unduh CSV (latihan / nutrisi / timbangan). /api tidak lewat proxy login, jadi cek pemilik di sini.
export async function GET(_request: Request, { params }: { params: Promise<{ jenis: string }> }) {
  const supabase = await supabaseAuth();
  const { data } = await supabase.auth.getClaims();
  const email = (data?.claims as { email?: string } | undefined)?.email;
  if (!data?.claims || !isOwnerEmail(email)) return new Response("Unauthorized", { status: 401 });

  const { jenis } = await params;
  if (!JENIS_VALID.includes(jenis as JenisExport)) return new Response("Unknown export type", { status: 404 });

  try {
    const csv = await buatExport(jenis as JenisExport);
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="gym-tracker-${NAMA_FILE[jenis as JenisExport]}-${todayWIB()}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Export failed:", err);
    return new Response("Export failed", { status: 500 });
  }
}
