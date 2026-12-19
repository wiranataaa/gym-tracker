"use client";

import { useState, useTransition } from "react";
import { tambahReminderApp } from "./actions.ts";

const ALERTS = [
  { n: 0, label: "On the day" },
  { n: 1, label: "1 day before" },
  { n: 3, label: "3 days before" },
  { n: 7, label: "1 week before" },
];

const input = "mt-1 w-full rounded-xl bg-black/30 px-3 py-3 text-base text-slate-100 outline-none ring-1 ring-white/10 placeholder:text-slate-600 focus:ring-emerald-400/60";

export function FormReminder({ besok }: { besok: string }) {
  const [buka, setBuka] = useState(false);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(besok);
  const [time, setTime] = useState("");
  const [repeat, setRepeat] = useState("none");
  const [alerts, setAlerts] = useState<number[]>([1, 0]);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const toggle = (n: number) => setAlerts((a) => (a.includes(n) ? a.filter((x) => x !== n) : [...a, n]));

  function simpan() {
    setError(null);
    start(async () => {
      const r = await tambahReminderApp({ title, note, date, time, repeat, alerts });
      if (!r.ok) return setError(r.error);
      setTitle("");
      setNote("");
      setTime("");
      setRepeat("none");
      setAlerts([1, 0]);
      setBuka(false);
    });
  }

  if (!buka) {
    return (
      <button onClick={() => setBuka(true)} className="w-full rounded-2xl bg-emerald-500 py-3.5 font-semibold text-emerald-950 active:scale-[0.98]">
        New reminder
      </button>
    );
  }

  return (
    <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <div className="flex items-center justify-between">
        <p className="font-medium">New reminder</p>
        <button onClick={() => setBuka(false)} className="text-xs text-slate-400">
          Close
        </button>
      </div>
      <label className="block text-xs text-slate-400">
        What
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="e.g. Pay the electricity bill" className={input} />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-xs text-slate-400">
          Date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={input} />
        </label>
        <label className="block text-xs text-slate-400">
          Time (optional)
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={input} />
        </label>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-xs text-slate-400">Message me on Telegram</legend>
        <div className="flex flex-wrap gap-1.5">
          {ALERTS.map((a) => (
            <button
              key={a.n}
              type="button"
              onClick={() => toggle(a.n)}
              className={`rounded-full px-3.5 py-1.5 text-sm ${alerts.includes(a.n) ? "bg-emerald-400/15 text-emerald-200 ring-1 ring-emerald-300/30" : "bg-white/5 text-slate-400"}`}
            >
              {a.label}
            </button>
          ))}
        </div>
      </fieldset>
      <label className="block text-xs text-slate-400">
        Repeat
        <select value={repeat} onChange={(e) => setRepeat(e.target.value)} className={input}>
          <option value="none">Does not repeat</option>
          <option value="weekly">Every week</option>
          <option value="monthly">Every month</option>
          <option value="yearly">Every year</option>
        </select>
      </label>
      <label className="block text-xs text-slate-400">
        Note (optional)
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={1000} placeholder="Anything you’ll want to see in the message" className={`${input} resize-none`} />
      </label>
      {error && <p className="text-sm text-red-300">{error}</p>}
      <button disabled={pending || !title.trim()} onClick={simpan} className="w-full rounded-xl bg-emerald-500 py-3 font-semibold text-emerald-950 active:scale-[0.98] disabled:opacity-50">
        {pending ? "Saving…" : "Save reminder"}
      </button>
      <p className="text-xs text-slate-500">Day-before and day-of reminders arrive in your morning message (around 05:30 WIB). If you set a time, I also message you right then (checked about every 5 minutes).</p>
    </section>
  );
}
