import { catatanSiap } from "@/lib/catatan/db.ts";

/** null kalau tabel Notes sudah ada; kalau belum, kartu petunjuk menjalankan SQL 024. */
export async function setupCatatan(judul: string) {
  if (await catatanSiap()) return null;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{judul}</h1>
      <div className="space-y-2 rounded-2xl border border-amber-300/20 bg-amber-400/10 p-4 text-sm">
        <p className="font-medium">One setup step is left</p>
        <p className="text-slate-300">
          The database needs the file <b>supabase/024_catatan.sql</b>. In Supabase: SQL Editor → New query → paste the file’s contents → Run. Claude Code will walk you through it.
        </p>
      </div>
    </div>
  );
}
