"use client";

import { useState, useTransition } from "react";
import { bacaRp, fmtRp } from "@/lib/finance/uang.ts";
import { simpanJatahGoalApp } from "./actions.ts";

export type GoalBagi = { id: number; nama: string; jatah: number | null; disetor: number; perBulan: number | null };

/** Setelah budget jelas: bagi sisa bulan ini ke goal-goal. Ini rencana; uangnya disisihkan lewat halaman Goals. */
export function BagiSisa({ bulan, sisa, goals }: { bulan: string; sisa: number; goals: GoalBagi[] }) {
  const [isi, setIsi] = useState<Record<number, string>>(() => Object.fromEntries(goals.map((g) => [g.id, g.jatah ? String(g.jatah) : ""])));
  const [pending, start] = useTransition();
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null);

  const angka = (t: string) => (t.trim() ? (bacaRp(t) ?? 0) : 0);
  // Yang sudah benar-benar disisihkan tetap terhitung walau jatahnya lebih kecil
  const terpakai = goals.reduce((a, g) => a + Math.max(angka(isi[g.id] ?? ""), g.disetor), 0);
  const bebas = sisa - terpakai;

  const simpan = () => {
    setPesan(null);
    start(async () => {
      const r = await simpanJatahGoalApp(bulan, goals.map((g) => ({ goalId: g.id, teks: isi[g.id] ?? "" })));
      setPesan(r.ok ? { ok: true, teks: "Saved." } : { ok: false, teks: r.error });
    });
  };

  return (
    <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <div>
        <p className="font-medium">Share it between your goals</p>
        <p className="mt-0.5 text-xs text-slate-400">Decide this month’s amounts after the budget is set. They can be different every month.</p>
      </div>

      {goals.map((g) => (
        <label key={g.id} className="block">
          <span className="flex items-baseline justify-between gap-2 text-sm">
            <span className="min-w-0 truncate">{g.nama}</span>
            {g.disetor > 0 && <span className="shrink-0 text-xs text-slate-500">{fmtRp(g.disetor)} set aside</span>}
          </span>
          <input
            value={isi[g.id] ?? ""}
            onChange={(e) => {
              setPesan(null);
              setIsi({ ...isi, [g.id]: e.target.value });
            }}
            inputMode="decimal"
            placeholder="0, or e.g. 500rb"
            className="mt-1 w-full rounded-xl bg-black/30 px-3 py-3 text-base text-slate-100 outline-none ring-1 ring-white/10 placeholder:text-slate-600 focus:ring-emerald-400/60"
          />
          {g.perBulan != null && <span className="mt-0.5 block text-[11px] text-slate-500">To meet its deadline: about {fmtRp(g.perBulan)} a month</span>}
        </label>
      ))}

      <div className="flex items-baseline justify-between border-t border-white/5 pt-3 text-sm">
        <span className="text-slate-400">{bebas < 0 ? "Over what’s left by" : "Not shared yet"}</span>
        <span className={`text-lg font-semibold ${bebas < 0 ? "text-red-300" : "text-emerald-300"}`}>{fmtRp(Math.abs(bebas))}</span>
      </div>
      <button disabled={pending} onClick={simpan} className="w-full rounded-xl bg-emerald-500 py-3 font-semibold text-emerald-950 active:scale-[0.98] disabled:opacity-50">
        {pending ? "Saving…" : "Save this month’s split"}
      </button>
      {pesan && <p className={`text-sm ${pesan.ok ? "text-emerald-300" : "text-red-300"}`}>{pesan.teks}</p>}
      <p className="text-xs text-slate-500">This is only a plan. When the money is in, tap “+ Set aside” on the Goals page.</p>
    </section>
  );
}
