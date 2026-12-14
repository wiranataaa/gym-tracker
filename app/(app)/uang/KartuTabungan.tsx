"use client";

import { useState, useTransition } from "react";
import { fmtRp } from "@/lib/finance/uang.ts";
import { aturGoalBulananApp } from "./actions.ts";

export type GoalRencana = { id: number; nama: string; icon: string; bulanan: number | null; disetor: number; terkumpul: number; target: number };

const input = "min-w-0 flex-1 rounded-xl bg-black/30 px-3 py-2 text-sm text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60";

/** Berapa yang mau ditabung ke tiap goal di siklus ini. Ikut dihitung di "belum dijatah". */
export function KartuTabungan({ goals, total, disetor }: { goals: GoalRencana[]; total: number; disetor: number }) {
  if (goals.length === 0) return null;
  return (
    <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <div className="flex items-baseline justify-between">
        <p className="text-sm font-medium text-slate-300">💎 Savings plan</p>
        <p className="text-xs text-slate-400">
          {fmtRp(disetor)} of {fmtRp(total)} saved this month
        </p>
      </div>
      <div className="space-y-2">
        {goals.map((g) => (
          <BarisGoal key={`${g.id}-${g.bulanan}-${g.disetor}`} g={g} />
        ))}
      </div>
      <p className="text-xs text-slate-500">The plan is part of “not assigned yet” above. Set money aside with: nabung macbook 1jt (or Move money under Accounts, which also moves the real money).</p>
    </section>
  );
}

function BarisGoal({ g }: { g: GoalRencana }) {
  const [buka, setBuka] = useState(false);
  const [nilai, setNilai] = useState(g.bulanan ? String(g.bulanan) : "");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const persen = g.bulanan ? Math.min(100, Math.round((g.disetor / g.bulanan) * 100)) : 0;
  return (
    <div className="rounded-xl bg-black/20 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-sm">
          {g.icon} {g.nama}
        </p>
        <button onClick={() => setBuka(!buka)} className="shrink-0 text-xs text-slate-400 underline">
          {buka ? "Close" : g.bulanan ? "Change" : "Set plan"}
        </button>
      </div>
      {g.bulanan ? (
        <>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-sky-400" style={{ width: `${persen}%` }} />
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {fmtRp(g.disetor)} of {fmtRp(g.bulanan)} this month · total saved {fmtRp(g.terkumpul)} of {fmtRp(g.target)}
          </p>
        </>
      ) : (
        <p className="mt-1 text-xs text-slate-500">No monthly amount yet · saved so far {fmtRp(g.terkumpul)} of {fmtRp(g.target)}</p>
      )}
      {buka && (
        <div className="mt-2 flex gap-2">
          <input value={nilai} onChange={(e) => setNilai(e.target.value)} inputMode="decimal" placeholder="per month, e.g. 1,5jt" className={input} />
          <button
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await aturGoalBulananApp(g.id, nilai);
                if (!r.ok) setError(r.error);
                else setBuka(false);
              })
            }
            className="rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-emerald-950 disabled:opacity-50"
          >
            {pending ? "…" : "Save"}
          </button>
        </div>
      )}
      {error && <p className="mt-1 text-sm text-red-300">{error}</p>}
    </div>
  );
}
