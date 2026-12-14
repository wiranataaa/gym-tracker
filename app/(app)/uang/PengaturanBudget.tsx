"use client";

import { useState, useTransition } from "react";
import { aturGajiBulananApp, aturMulaiSiklusApp } from "./actions.ts";

const input = "min-w-0 flex-1 rounded-xl bg-black/30 px-3 py-2.5 text-sm text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60";

export function PengaturanBudget({ gaji, mulai }: { gaji: number | null; mulai: number }) {
  const [gajiBaru, setGajiBaru] = useState(gaji ? String(gaji) : "");
  const [hari, setHari] = useState(String(mulai));
  const [pending, start] = useTransition();
  const [info, setInfo] = useState<{ ok: boolean; teks: string } | null>(null);

  function simpan(fn: () => Promise<{ ok: boolean; error?: string }>) {
    setInfo(null);
    start(async () => {
      const r = await fn();
      setInfo(r.ok ? { ok: true, teks: "Saved" } : { ok: false, teks: r.error ?? "Failed" });
    });
  }

  return (
    <details className="rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <summary className="cursor-pointer text-sm font-medium text-slate-300">⚙️ Budget month and income</summary>
      <div className="mt-3 space-y-3">
        <div>
          <p className="text-xs text-slate-400">Your usual monthly income. Used to plan budgets before the salary arrives; once income is logged, the real amount takes over.</p>
          <div className="mt-1.5 flex gap-2">
            <input value={gajiBaru} onChange={(e) => setGajiBaru(e.target.value)} inputMode="decimal" placeholder="e.g. 15jt" className={input} />
            <button disabled={pending} onClick={() => simpan(() => aturGajiBulananApp(gajiBaru))} className="rounded-xl bg-white/10 px-4 text-sm disabled:opacity-50">
              Save
            </button>
          </div>
        </div>
        <div>
          <p className="text-xs text-slate-400">The budget month starts on day… (use your payday, e.g. 25, so one salary and its spending sit in the same month; 1 = calendar month).</p>
          <div className="mt-1.5 flex gap-2">
            <input value={hari} onChange={(e) => setHari(e.target.value)} inputMode="numeric" placeholder="1 to 28" className={input} />
            <button disabled={pending} onClick={() => simpan(() => aturMulaiSiklusApp(hari))} className="rounded-xl bg-white/10 px-4 text-sm disabled:opacity-50">
              Save
            </button>
          </div>
        </div>
        {info && <p className={`text-sm ${info.ok ? "text-emerald-300" : "text-red-300"}`}>{info.teks}</p>}
      </div>
    </details>
  );
}
