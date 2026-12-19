import Link from "next/link";
import { requireOwner } from "@/lib/auth.ts";
import { ambilJurnal, listJurnal, nudgeJurnalNyala, tanggalJurnal } from "@/lib/catatan/db.ts";
import { runutanJurnal, tanggalValid } from "@/lib/catatan/waktu.ts";
import { addDays, tglLengkap, tglPendek, todayWIB } from "@/lib/time.ts";
import { FormJurnal } from "../FormJurnal.tsx";
import { NudgeJurnal } from "../NudgeJurnal.tsx";
import { setupCatatan } from "../SetupCatatan.tsx";
import { MOOD_LABEL } from "../util.ts";

export const dynamic = "force-dynamic";

export default async function JurnalPage({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  await requireOwner();
  const setup = await setupCatatan("Journal");
  if (setup) return setup;

  const today = todayWIB();
  const { d } = await searchParams;
  const tanggal = d && tanggalValid(d) && d <= today ? d : today;
  const [ada, riwayat, tgl, nudge] = await Promise.all([ambilJurnal(tanggal), listJurnal(40), tanggalJurnal(today), nudgeJurnalNyala()]);
  const runutan = runutanJurnal(tgl, today);
  const kemarin = addDays(today, -1);

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Journal</h1>
          <p className="mt-1 text-sm text-slate-400">{tanggal === today ? `Today, ${tglPendek(today)}` : tglLengkap(tanggal)}</p>
        </div>
        {runutan > 0 && <span className="rounded-full bg-white/5 px-3 py-1 text-xs text-slate-300">{runutan}-day streak</span>}
      </div>

      {tanggal !== today && (
        <Link href="/catatan/jurnal" className="block rounded-xl bg-white/5 px-4 py-2.5 text-center text-sm text-slate-300">
          Back to today
        </Link>
      )}
      {tanggal === today && !ada && (
        <Link href={`/catatan/jurnal?d=${kemarin}`} className="block text-center text-xs text-slate-500 underline">
          Forgot yesterday? Write it now
        </Link>
      )}

      <FormJurnal
        key={tanggal}
        tanggal={tanggal}
        ada={!!ada}
        awal={{ mood: ada?.mood ?? null, highlight: ada?.highlight ?? "", grateful: ada?.grateful ?? "", body: ada?.body ?? "", tomorrow: ada?.tomorrow ?? "" }}
      />

      <NudgeJurnal nyala={nudge} />

      <div className="space-y-2">
        <p className="px-1 text-sm font-medium text-slate-300">Past entries</p>
        {riwayat.filter((j) => j.date !== tanggal).length === 0 ? (
          <div className="rounded-2xl border border-white/5 bg-white/[0.04] p-4 text-sm text-slate-400">Your past entries will show up here.</div>
        ) : (
          riwayat
            .filter((j) => j.date !== tanggal)
            .map((j) => (
              <details key={j.id} className="rounded-2xl border border-white/5 bg-white/[0.04] p-4">
                <summary className="flex cursor-pointer items-center justify-between gap-3 text-sm">
                  <span className="font-medium">{tglPendek(j.date)}</span>
                  <span className="truncate text-xs text-slate-400">{j.mood ? `Mood ${j.mood}/5 · ${MOOD_LABEL[j.mood]}` : j.highlight.slice(0, 40)}</span>
                </summary>
                <div className="mt-3 space-y-2 text-sm text-slate-300">
                  {j.highlight && <p><span className="text-slate-500">Best moment:</span> {j.highlight}</p>}
                  {j.grateful && <p><span className="text-slate-500">Grateful for:</span> {j.grateful}</p>}
                  {j.body && <p className="whitespace-pre-wrap">{j.body}</p>}
                  {j.tomorrow && <p><span className="text-slate-500">Focus for the next day:</span> {j.tomorrow}</p>}
                  <Link href={`/catatan/jurnal?d=${j.date}`} className="inline-block text-xs text-emerald-300">
                    Edit this entry
                  </Link>
                </div>
              </details>
            ))
        )}
      </div>
    </div>
  );
}
