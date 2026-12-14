"use client";

import { useState, useTransition } from "react";
import { aturMulaiApp } from "./actions.ts";

export function TanggalMulai({ tanggal }: { tanggal: string | null }) {
  const [nilai, setNilai] = useState(tanggal ?? "");
  const [pending, start] = useTransition();
  const [info, setInfo] = useState<{ ok: boolean; teks: string } | null>(null);
  return (
    <details className="rounded-2xl border border-white/5 bg-white/[0.04] p-4 text-sm text-slate-300">
      <summary className="cursor-pointer font-medium">Tracking start date</summary>
      <div className="mt-3 space-y-2">
        <p className="text-xs text-slate-400">Before this date the bot stays quiet (no daily “log your spending” reminder). You can still set up accounts, goals, and budgets, and log entries any time.</p>
        <div className="flex gap-2">
          <input type="date" value={nilai} onChange={(e) => setNilai(e.target.value)} className="min-w-0 flex-1 rounded-xl bg-black/30 px-3 py-2.5 text-sm text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60" />
          <button
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await aturMulaiApp(nilai);
                setInfo(r.ok ? { ok: true, teks: "Saved" } : { ok: false, teks: r.error });
              })
            }
            className="rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-emerald-950 disabled:opacity-50"
          >
            {pending ? "…" : "Save"}
          </button>
        </div>
        {info && <p className={`text-sm ${info.ok ? "text-emerald-300" : "text-red-300"}`}>{info.teks}</p>}
      </div>
    </details>
  );
}
