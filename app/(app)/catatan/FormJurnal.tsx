"use client";

import { useState, useTransition } from "react";
import { simpanJurnalApp } from "./actions.ts";

const MOOD = [
  { n: 1, label: "Rough" },
  { n: 2, label: "Meh" },
  { n: 3, label: "Okay" },
  { n: 4, label: "Good" },
  { n: 5, label: "Great" },
];

export type IsiJurnalView = { mood: number | null; highlight: string; grateful: string; body: string; tomorrow: string };

const area = "mt-1 w-full resize-none rounded-xl bg-black/30 px-3 py-2.5 text-base text-slate-100 outline-none ring-1 ring-white/10 placeholder:text-slate-600 focus:ring-emerald-400/60";

export function FormJurnal({ tanggal, awal, ada }: { tanggal: string; awal: IsiJurnalView; ada: boolean }) {
  const [f, setF] = useState<IsiJurnalView>(awal);
  const [pending, start] = useTransition();
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null);

  const ubah = (patch: Partial<IsiJurnalView>) => {
    setPesan(null);
    setF({ ...f, ...patch });
  };

  function simpan() {
    setPesan(null);
    start(async () => {
      const r = await simpanJurnalApp(tanggal, f);
      setPesan(r.ok ? { ok: true, teks: "Saved." } : { ok: false, teks: r.error });
    });
  }

  return (
    <section className="space-y-4 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <div>
        <p className="mb-2 text-xs uppercase tracking-wide text-slate-500">How was your day?</p>
        <div className="grid grid-cols-5 gap-1.5">
          {MOOD.map((m) => (
            <button
              key={m.n}
              type="button"
              onClick={() => ubah({ mood: f.mood === m.n ? null : m.n })}
              className={`rounded-xl py-2.5 text-center ${f.mood === m.n ? "bg-emerald-400/15 ring-1 ring-emerald-300/40" : "bg-white/5"}`}
            >
              <span className="block text-lg font-semibold">{m.n}</span>
              <span className="block text-[10px] text-slate-400">{m.label}</span>
            </button>
          ))}
        </div>
      </div>

      <label className="block text-xs text-slate-400">
        Best moment of the day
        <textarea value={f.highlight} onChange={(e) => ubah({ highlight: e.target.value })} rows={2} maxLength={500} placeholder="One thing that went well" className={area} />
      </label>
      <label className="block text-xs text-slate-400">
        Grateful for
        <textarea value={f.grateful} onChange={(e) => ubah({ grateful: e.target.value })} rows={2} maxLength={500} placeholder="Small things count" className={area} />
      </label>
      <label className="block text-xs text-slate-400">
        Write freely
        <textarea value={f.body} onChange={(e) => ubah({ body: e.target.value })} rows={7} maxLength={8000} placeholder="What’s on your mind? What did you learn? What bothered you?" className={area} />
      </label>
      <label className="block text-xs text-slate-400">
        Focus for tomorrow
        <textarea value={f.tomorrow} onChange={(e) => ubah({ tomorrow: e.target.value })} rows={2} maxLength={500} placeholder="The one thing that would make tomorrow a win" className={area} />
      </label>

      <div className="flex items-center gap-3">
        <button disabled={pending} onClick={simpan} className="rounded-xl bg-emerald-500 px-6 py-3 font-semibold text-emerald-950 active:scale-[0.98] disabled:opacity-60">
          {pending ? "Saving…" : ada ? "Update entry" : "Save entry"}
        </button>
        {pesan && <span className={`text-sm ${pesan.ok ? "text-emerald-300" : "text-red-300"}`}>{pesan.teks}</span>}
      </div>
      <p className="text-xs text-slate-500">Everything is optional. Clearing every field removes the entry.</p>
    </section>
  );
}
