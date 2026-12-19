import { requireOwner } from "@/lib/auth.ts";
import { kapanTeks } from "@/lib/catatan/waktu.ts";
import { addDays, tglPendek, todayWIB } from "@/lib/time.ts";
import { listTugas, tugasSiap, type Tugas } from "@/lib/tugas/db.ts";
import { BarisTugas, type TugasView } from "./BarisTugas.tsx";
import { FormTugas } from "./FormTugas.tsx";

export const dynamic = "force-dynamic";

function tenggatTeks(t: Tugas, today: string): string {
  if (!t.date) return "";
  const k = kapanTeks(t.date, today);
  return `${k ? `${k[0].toUpperCase()}${k.slice(1)}` : tglPendek(t.date)}${t.time ? ` · ${t.time}` : ""}`;
}

export default async function TugasPage() {
  await requireOwner();
  if (!(await tugasSiap())) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Tasks</h1>
        <div className="space-y-2 rounded-2xl border border-amber-300/20 bg-amber-400/10 p-4 text-sm">
          <p className="font-medium">One setup step is left</p>
          <p className="text-slate-300">
            The database needs the file <b>supabase/025_tugas.sql</b>. In Supabase: SQL Editor → New query → paste the file’s contents → Run. Claude Code will walk you through it.
          </p>
        </div>
      </div>
    );
  }

  const today = todayWIB();
  const [terbuka, selesai] = await Promise.all([listTugas({ selesai: false }), listTugas({ selesai: true, limit: 20 })]);
  const view = (t: Tugas): TugasView => ({ id: t.id, title: t.title, high: t.priority === "high", done: t.done, tenggat: tenggatTeks(t, today), terlewat: !!t.date && t.date < today && !t.done });
  const urut = (a: Tugas, b: Tugas) => Number(b.priority === "high") - Number(a.priority === "high");
  const terlewat = terbuka.filter((t) => t.date && t.date < today).sort(urut);
  const hariIni = terbuka.filter((t) => t.date === today).sort(urut);
  const nanti = terbuka.filter((t) => t.date && t.date > today);
  const tanpa = terbuka.filter((t) => !t.date).sort(urut);

  const kelompok: { judul: string; warna?: string; isi: Tugas[] }[] = [
    { judul: "Overdue", warna: "text-amber-200", isi: terlewat },
    { judul: "Today", isi: hariIni },
    { judul: "Upcoming", isi: nanti },
    { judul: "Someday", isi: tanpa },
  ].filter((k) => k.isi.length > 0);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Tasks</h1>
        <p className="mt-1 text-sm text-slate-400">
          {terbuka.length === 0 ? "Nothing open. Enjoy it." : `${terbuka.length} open${hariIni.length ? `, ${hariIni.length} for today` : ""}${terlewat.length ? `, ${terlewat.length} overdue` : ""}`}
        </p>
      </div>

      <FormTugas hariIni={today} besok={addDays(today, 1)} />

      {kelompok.map((k) => (
        <div key={k.judul} className="space-y-2">
          <p className={`px-1 text-sm font-medium ${k.warna ?? "text-slate-300"}`}>{k.judul}</p>
          {k.isi.map((t) => (
            <BarisTugas key={`${t.id}-${t.date}-${t.priority}`} t={view(t)} />
          ))}
        </div>
      ))}

      {selesai.length > 0 && (
        <details>
          <summary className="cursor-pointer px-1 text-sm text-slate-400">Done recently ({selesai.length})</summary>
          <div className="mt-2 space-y-2">
            {selesai.map((t) => (
              <BarisTugas key={`${t.id}-done`} t={view(t)} />
            ))}
          </div>
        </details>
      )}
      <p className="px-1 text-xs text-slate-500">On Telegram: /todo fri 15:00 call the dentist, /tasks, /done.</p>
    </div>
  );
}
