"use client";

import { useState, useTransition } from "react";
import { hapusTugasApp, prioritasTugasApp, selesaiTugasApp, tundaTugasApp } from "./actions.ts";

export type TugasView = { id: number; title: string; high: boolean; done: boolean; tenggat: string; terlewat: boolean };

export function BarisTugas({ t }: { t: TugasView }) {
  const [pending, start] = useTransition();
  const [hapus, setHapus] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const jalan = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Something went wrong");
    });

  return (
    <article className={`rounded-2xl border bg-white/[0.04] px-4 py-3 ${t.terlewat ? "border-amber-300/25" : "border-white/5"} ${pending ? "opacity-60" : ""}`}>
      <div className="flex items-start gap-3">
        <button
          aria-label={t.done ? "Mark as not done" : "Mark as done"}
          disabled={pending}
          onClick={() => jalan(() => selesaiTugasApp(t.id, !t.done))}
          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${t.done ? "border-emerald-400 bg-emerald-400 text-emerald-950" : "border-slate-500"}`}
        >
          {t.done && (
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          )}
        </button>
        <div className="min-w-0 flex-1">
          <p className={`break-words text-[15px] ${t.done ? "text-slate-500 line-through" : "text-slate-100"}`}>{t.title}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs">
            {t.tenggat && <span className={t.terlewat ? "text-amber-200" : "text-slate-400"}>{t.tenggat}</span>}
            {t.high && !t.done && <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[11px] text-amber-200">High</span>}
          </p>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 pl-9 text-xs text-slate-500">
        {!t.done && (
          <>
            <button disabled={pending} onClick={() => jalan(() => tundaTugasApp(t.id))}>
              Do tomorrow
            </button>
            <button disabled={pending} onClick={() => jalan(() => prioritasTugasApp(t.id, !t.high))}>
              {t.high ? "Normal priority" : "Mark high"}
            </button>
          </>
        )}
        {hapus ? (
          <span className="flex gap-3">
            <button disabled={pending} onClick={() => jalan(() => hapusTugasApp(t.id))} className="text-red-300">
              Yes, delete
            </button>
            <button onClick={() => setHapus(false)}>Keep</button>
          </span>
        ) : (
          <button onClick={() => setHapus(true)} className="text-red-300/70">
            Delete
          </button>
        )}
      </div>
      {error && <p className="mt-1.5 pl-9 text-sm text-red-300">{error}</p>}
    </article>
  );
}
