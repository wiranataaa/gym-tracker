"use client";

import { useState, useTransition } from "react";
import { fmtRp } from "@/lib/finance/uang.ts";
import { aturBudgetApp } from "./actions.ts";

export type KategoriView = {
  id: number | null;
  label: string;
  jumlah: number;
  persen: number;
  budget: number | null;
  status: "aman" | "hampir" | "lewat" | null;
};

const WARNA = { aman: "bg-emerald-400", hampir: "bg-amber-400", lewat: "bg-red-400" } as const;

export function KategoriBulan({ items, tanpaPengeluaran }: { items: KategoriView[]; tanpaPengeluaran: { id: number; label: string; budget: number | null }[] }) {
  return (
    <div className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      {items.length === 0 && <p className="text-sm text-slate-400">No spending this month yet.</p>}
      {items.map((k) => (
        <BarisKategori key={`${k.id}-${k.budget}`} k={k} />
      ))}
      {tanpaPengeluaran.filter((c) => c.budget == null).length > 0 && (
        <details className="text-sm text-slate-400">
          <summary className="cursor-pointer">Set a budget for another category</summary>
          <div className="mt-2 space-y-2">
            {tanpaPengeluaran
              .filter((c) => c.budget == null)
              .map((c) => (
                <BarisKategori key={c.id} k={{ id: c.id, label: c.label, jumlah: 0, persen: 0, budget: null, status: null }} />
              ))}
          </div>
        </details>
      )}
    </div>
  );
}

function BarisKategori({ k }: { k: KategoriView }) {
  const [edit, setEdit] = useState(false);
  const [nilai, setNilai] = useState(k.budget ? String(k.budget) : "");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const pctBudget = k.budget ? Math.round((k.jumlah / k.budget) * 100) : null;

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="min-w-0 truncate">{k.label}</span>
        <span className="shrink-0">
          <b>{fmtRp(k.jumlah)}</b>
          <span className="text-slate-500"> · {k.persen}%</span>
        </span>
      </div>
      <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-white/10">
        <div className={`h-full rounded-full ${k.status ? WARNA[k.status] : "bg-sky-400"}`} style={{ width: `${Math.min(100, pctBudget ?? k.persen)}%` }} />
      </div>
      <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
        <span>{k.budget ? `${pctBudget}% of ${fmtRp(k.budget)} budget` : "no budget"}</span>
        {k.id != null && (
          <button onClick={() => setEdit(!edit)} className="underline">
            {edit ? "Close" : k.budget ? "Change budget" : "Set budget"}
          </button>
        )}
      </div>
      {edit && k.id != null && (
        <div className="mt-2 space-y-1">
          <div className="flex gap-2">
            <input value={nilai} onChange={(e) => setNilai(e.target.value)} inputMode="decimal" placeholder="monthly budget, e.g. 2jt (empty = none)" className="min-w-0 flex-1 rounded-xl bg-black/30 px-3 py-2 text-sm text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60" />
            <button
              disabled={pending}
              onClick={() => {
                setError(null);
                start(async () => {
                  const r = await aturBudgetApp(k.id!, nilai);
                  if (!r.ok) setError(r.error);
                  else setEdit(false);
                });
              }}
              className="rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-emerald-950 disabled:opacity-50"
            >
              {pending ? "…" : "Save"}
            </button>
          </div>
          {error && <p className="text-sm text-red-300">{error}</p>}
        </div>
      )}
    </div>
  );
}
