"use client";

import { useState, useTransition } from "react";
import { geserReminderApp, hapusReminderApp, selesaiReminderApp } from "./actions.ts";

export type ReminderView = {
  id: number;
  title: string;
  note: string;
  tanggalLabel: string;
  kapan: string;
  jam: string | null;
  ulang: "none" | "weekly" | "monthly" | "yearly";
  alerts: string;
  selesai: boolean;
  terlewat: boolean;
};

export function BarisReminder({ r }: { r: ReminderView }) {
  const [pending, start] = useTransition();
  const [hapus, setHapus] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const jalan = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const x = await fn();
      if (!x.ok) setError(x.error ?? "Something went wrong");
    });

  return (
    <article className={`rounded-2xl border bg-white/[0.04] p-4 ${r.terlewat ? "border-amber-300/25" : "border-white/5"} ${r.selesai ? "opacity-60" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`font-medium ${r.selesai ? "line-through" : ""}`}>{r.title}</p>
          <p className="mt-0.5 text-sm text-slate-400">
            {r.tanggalLabel}
            {r.jam ? ` · ${r.jam}` : ""}
            {r.kapan ? ` · ${r.kapan}` : ""}
          </p>
        </div>
        {r.terlewat && <span className="shrink-0 rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[11px] text-amber-200">Overdue</span>}
      </div>
      {r.note && <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-300">{r.note}</p>}
      <p className="mt-1.5 text-xs text-slate-500">
        {r.alerts}
        {r.ulang !== "none" ? ` · repeats ${r.ulang === "weekly" ? "weekly" : r.ulang === "monthly" ? "monthly" : "yearly"}` : ""}
      </p>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-white/5 pt-2.5 text-xs text-slate-400">
        {r.selesai ? (
          <button disabled={pending} onClick={() => jalan(() => selesaiReminderApp(r.id, false))}>
            Reopen
          </button>
        ) : (
          <>
            {r.ulang === "none" && (
              <button disabled={pending} onClick={() => jalan(() => selesaiReminderApp(r.id, true))} className="font-medium text-emerald-300">
                Mark done
              </button>
            )}
            {r.ulang === "none" && (
              <>
                <button disabled={pending} onClick={() => jalan(() => geserReminderApp(r.id, 1))}>
                  +1 day
                </button>
                <button disabled={pending} onClick={() => jalan(() => geserReminderApp(r.id, 7))}>
                  +1 week
                </button>
              </>
            )}
          </>
        )}
        {hapus ? (
          <span className="flex gap-3">
            <button disabled={pending} onClick={() => jalan(() => hapusReminderApp(r.id))} className="text-red-300">
              Yes, delete
            </button>
            <button onClick={() => setHapus(false)}>Keep</button>
          </span>
        ) : (
          <button onClick={() => setHapus(true)} className="text-red-300/80">
            Delete
          </button>
        )}
      </div>
      {error && <p className="mt-2 text-sm text-red-300">{error}</p>}
    </article>
  );
}
