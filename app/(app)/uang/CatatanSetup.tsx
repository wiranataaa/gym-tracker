import { statusKeuangan } from "@/lib/finance/db.ts";

/** null kalau tabel Money sudah lengkap; kalau belum, kartu petunjuk file SQL mana yang perlu dijalankan. */
export async function catatanSetup(judul: string) {
  const status = await statusKeuangan();
  if (status === "ok") return null;
  const file = status === "perlu016" ? "016_keuangan.sql" : "017_money_alur.sql";
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{judul}</h1>
      <div className="space-y-2 rounded-2xl border border-amber-300/20 bg-amber-400/10 p-4 text-sm">
        <p className="font-medium">One setup step is left</p>
        <p className="text-slate-300">
          The database needs the file <b>supabase/{file}</b>. In Supabase: SQL Editor → New query → paste the file’s contents → Run. Claude Code will walk you through it.
        </p>
      </div>
    </div>
  );
}
