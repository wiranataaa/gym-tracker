"use client";

import { useState, useTransition } from "react";
import { tambahTugasApp } from "./actions.ts";

const input = "mt-1 w-full rounded-xl bg-black/30 px-3 py-3 text-base text-slate-100 outline-none ring-1 ring-white/10 placeholder:text-slate-600 focus:ring-emerald-400/60";

export function FormTugas({ hariIni, besok }: { hariIni: string; besok: string }) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [high, setHigh] = useState(false);
  const [rinci, setRinci] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function simpan() {
    if (!title.trim() || pending) return;
    setError(null);
    start(async () => {
      const r = await tambahTugasApp({ title, note: "", date, time, priority: high ? "high" : "normal" });
      if (!r.ok) return setError(r.error);
      setTitle("");
      setDate("");
      setTime("");
      setHigh(false);
      setRinci(false);
    });
  }

  return (
    <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <div className="flex gap-2">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && simpan()}
          maxLength={200}
          enterKeyHint="done"
          placeholder="Add a task, e.g. Call the dentist"
          className="min-w-0 flex-1 rounded-xl bg-black/30 px-3 py-3 text-base text-slate-100 outline-none ring-1 ring-white/10 placeholder:text-slate-600 focus:ring-emerald-400/60"
        />
        <button disabled={pending || !title.trim()} onClick={simpan} className="rounded-xl bg-emerald-500 px-5 py-3 font-semibold text-emerald-950 active:scale-[0.98] disabled:opacity-50">
          {pending ? "…" : "Add"}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={() => { setDate(hariIni); setRinci(true); }} className={`rounded-full px-3.5 py-1.5 text-sm ${date === hariIni ? "bg-emerald-400/15 text-emerald-200 ring-1 ring-emerald-300/30" : "bg-white/5 text-slate-400"}`}>
          Today
        </button>
        <button type="button" onClick={() => { setDate(besok); setRinci(true); }} className={`rounded-full px-3.5 py-1.5 text-sm ${date === besok ? "bg-emerald-400/15 text-emerald-200 ring-1 ring-emerald-300/30" : "bg-white/5 text-slate-400"}`}>
          Tomorrow
        </button>
        <button type="button" onClick={() => setRinci(!rinci)} className="rounded-full bg-white/5 px-3.5 py-1.5 text-sm text-slate-400">
          {date ? "Change date/time" : "Pick date/time"}
        </button>
        <button type="button" onClick={() => setHigh(!high)} className={`rounded-full px-3.5 py-1.5 text-sm ${high ? "bg-amber-400/15 text-amber-200 ring-1 ring-amber-300/30" : "bg-white/5 text-slate-400"}`}>
          High priority
        </button>
      </div>

      {rinci && (
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-xs text-slate-400">
            Date
            <input type="date" value={date} min={hariIni} onChange={(e) => setDate(e.target.value)} className={input} />
          </label>
          <label className="block text-xs text-slate-400">
            Time (optional)
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={input} />
          </label>
          <p className="col-span-2 text-xs text-slate-500">With a time, I message you on Telegram at that time (checked about every 5 minutes).</p>
        </div>
      )}
      {error && <p className="text-sm text-red-300">{error}</p>}
    </section>
  );
}
