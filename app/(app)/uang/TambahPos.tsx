"use client";

import { useState, useTransition } from "react";
import { tambahPosApp, type TipePos } from "./actions.ts";
import { labelBulan } from "./util.ts";

const input = "mt-1 w-full rounded-xl bg-black/30 px-3 py-2.5 text-sm text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60";

export function TambahPos({ bulan, mulai = 1 }: { bulan: string; mulai?: number }) {
  const [buka, setBuka] = useState(false);
  const [nama, setNama] = useState("");
  const [ikon, setIkon] = useState("📌");
  const [kata, setKata] = useState("");
  const [tipe, setTipe] = useState<TipePos>("fleksibel");
  const [budget, setBudget] = useState("");
  const [pending, start] = useTransition();
  const [info, setInfo] = useState<{ ok: boolean; teks: string } | null>(null);

  if (!buka) {
    return (
      <button onClick={() => setBuka(true)} className="w-full rounded-2xl border border-dashed border-white/15 py-3.5 text-sm font-medium text-slate-300 active:bg-white/5">
        ＋ Add a category
      </button>
    );
  }

  return (
    <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <div className="flex items-center justify-between">
        <p className="font-medium">New category</p>
        <button onClick={() => setBuka(false)} className="text-xs text-slate-400 underline">
          Close
        </button>
      </div>
      <div className="grid grid-cols-[4.5rem_1fr] gap-2">
        <label className="block text-xs text-slate-400">
          Emoji
          <input value={ikon} onChange={(e) => setIkon(e.target.value)} maxLength={4} className={`${input} text-center`} />
        </label>
        <label className="block text-xs text-slate-400">
          Name
          <input value={nama} onChange={(e) => setNama(e.target.value)} maxLength={30} placeholder="e.g. Self grooming" className={input} />
        </label>
      </div>
      <label className="block text-xs text-slate-400">
        What belongs here (words, separated by commas)
        <input value={kata} onChange={(e) => setKata(e.target.value)} placeholder="haircut, potong rambut, pomade, barber" className={input} />
      </label>
      <p className="-mt-1 text-xs text-slate-500">When you log “potong rambut 50rb” or a receipt mentions these words, it lands here automatically. You can always change a category on an entry.</p>
      <label className="block text-xs text-slate-400">
        Kind
        <select value={tipe} onChange={(e) => setTipe(e.target.value as TipePos)} className={input}>
          <option value="fleksibel">Flexible (shows what’s left per day)</option>
          <option value="mingguan">Weekly allowance (also shows what’s left this week)</option>
          <option value="tetap">Fixed monthly bill (shows paid / not paid yet)</option>
        </select>
      </label>
      <label className="block text-xs text-slate-400">
        Monthly budget from {labelBulan(bulan, mulai)} (optional)
        <input value={budget} onChange={(e) => setBudget(e.target.value)} inputMode="decimal" placeholder="e.g. 300rb" className={input} />
      </label>
      {info && <p className={`text-sm ${info.ok ? "text-emerald-300" : "text-red-300"}`}>{info.teks}</p>}
      <button
        disabled={pending || !nama.trim()}
        onClick={() =>
          start(async () => {
            const r = await tambahPosApp({ name: nama, icon: ikon, keywords: kata, tipe, budget, bulan });
            if (r.ok) {
              setInfo({ ok: true, teks: `✅ Added ${nama.trim()}` });
              setNama("");
              setKata("");
              setBudget("");
              setBuka(false);
            } else setInfo({ ok: false, teks: r.error });
          })
        }
        className="w-full rounded-xl bg-emerald-500 py-3 font-semibold text-emerald-950 active:scale-[0.98] disabled:opacity-50"
      >
        {pending ? "…" : "Add category"}
      </button>
    </section>
  );
}
