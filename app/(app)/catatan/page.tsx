import Link from "next/link";
import { requireOwner } from "@/lib/auth.ts";
import { ambilJurnal, catatanKenangan, hitungNote, infoKejadian, listNotes, listReminders, tanggalJurnal } from "@/lib/catatan/db.ts";
import { kapanTeks, runutanJurnal } from "@/lib/catatan/waktu.ts";
import { tglPendek, todayWIB } from "@/lib/time.ts";
import { FormNote } from "./FormNote.tsx";
import { KartuNote } from "./KartuNote.tsx";
import { setupCatatan } from "./SetupCatatan.tsx";
import { MOOD_LABEL, toNoteView } from "./util.ts";

export const dynamic = "force-dynamic";

export default async function CatatanHariIni() {
  await requireOwner();
  const setup = await setupCatatan("Today");
  if (setup) return setup;

  const today = todayWIB();
  const [jurnal, tglJurnal, pins, kenangan, total, reminders] = await Promise.all([
    ambilJurnal(today),
    tanggalJurnal(today),
    listNotes({ pinned: true, limit: 3 }),
    catatanKenangan(today),
    hitungNote(),
    listReminders({ selesai: false }),
  ]);

  const dekat = reminders
    .map((r) => ({ r, info: infoKejadian(r, today) }))
    .filter((x) => x.info.hariLagi <= 7)
    .sort((a, b) => (a.info.tanggal < b.info.tanggal ? -1 : 1))
    .slice(0, 4);
  const runutan = runutanJurnal(tglJurnal, today);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Today</h1>
        <p className="mt-1 text-sm text-slate-400">{tglPendek(today)}</p>
      </div>

      <FormNote />

      <section className="space-y-2 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
        <div className="flex items-center justify-between">
          <p className="font-medium">Journal</p>
          {runutan > 0 && <span className="text-xs text-slate-400">{runutan}-day streak</span>}
        </div>
        {jurnal ? (
          <>
            <p className="text-sm text-slate-300">
              Written today{jurnal.mood ? ` · mood ${jurnal.mood}/5 (${MOOD_LABEL[jurnal.mood]})` : ""}.
            </p>
            {jurnal.highlight && <p className="text-sm text-slate-400">Best moment: {jurnal.highlight}</p>}
            <Link href="/catatan/jurnal" className="inline-block text-sm text-emerald-300">
              Edit today’s entry
            </Link>
          </>
        ) : (
          <>
            <p className="text-sm text-slate-400">Nothing yet today. Two minutes before bed is enough.</p>
            <Link href="/catatan/jurnal" className="block rounded-xl bg-white/10 py-3 text-center font-medium active:bg-white/20">
              Write today’s entry
            </Link>
          </>
        )}
      </section>

      <section className="space-y-2 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
        <div className="flex items-center justify-between">
          <p className="font-medium">Coming up</p>
          <Link href="/catatan/pengingat" className="text-xs text-slate-400">
            All reminders
          </Link>
        </div>
        {dekat.length === 0 ? (
          <p className="text-sm text-slate-400">Nothing in the next 7 days.</p>
        ) : (
          <ul className="divide-y divide-white/5">
            {dekat.map(({ r, info }) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 truncate">{r.title}</span>
                <span className={`shrink-0 text-xs ${info.terlewat ? "text-amber-200" : "text-slate-400"}`}>
                  {kapanTeks(info.tanggal, today) || tglPendek(info.tanggal)}
                  {r.time ? ` · ${r.time}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {pins.length > 0 && (
        <div className="space-y-2">
          <p className="px-1 text-sm font-medium text-slate-300">Pinned</p>
          {pins.map((n) => (
            <KartuNote key={n.id} n={toNoteView(n)} kompak />
          ))}
        </div>
      )}

      {kenangan && (
        <div className="space-y-2">
          <p className="px-1 text-sm font-medium text-slate-300">From your notes</p>
          <KartuNote n={toNoteView(kenangan)} kompak />
        </div>
      )}

      <p className="px-1 text-xs text-slate-500">
        {total} {total === 1 ? "note" : "notes"} saved.{" "}
        <Link href="/catatan/notes" className="text-slate-400 underline">
          Browse all
        </Link>
        . On Telegram: /note, /idea, /quote, /remind, /journal.
      </p>
    </div>
  );
}
