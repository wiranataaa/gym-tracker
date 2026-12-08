"use client";

import { useState, useTransition } from "react";
import type { Pengaturan } from "@/lib/pengaturan/db.ts";
import type { OverrideRamadan } from "@/lib/ramadan/ramadan.ts";
import { KET_FASE, LABEL_FASE, type Fase } from "@/lib/program/fase.ts";
import { Stepper } from "../_components/Stepper.tsx";
import { simpanPengaturan } from "./actions.ts";

const MODE: { nilai: OverrideRamadan; judul: string; ket: string }[] = [
  { nilai: "auto", judul: "Automatic", ket: "Turns on by itself on the Ramadan dates below." },
  { nilai: "on", judul: "Always on", ket: "Force Ramadan mode now." },
  { nilai: "off", judul: "Always off", ket: "Ignore the Ramadan dates." },
];

export function FormPengaturan({ awal }: { awal: Pengaturan }) {
  const [p, setP] = useState<Pengaturan>(awal);
  const [error, setError] = useState<string | null>(null);
  const [tersimpan, setTersimpan] = useState(false);
  const [pending, start] = useTransition();

  const ubah = <K extends keyof Pengaturan>(k: K, v: Pengaturan[K]) => {
    setTersimpan(false);
    setP((prev) => ({ ...prev, [k]: v }));
  };

  function simpan() {
    setError(null);
    setTersimpan(false);
    start(async () => {
      const r = await simpanPengaturan(p);
      if (r.ok) setTersimpan(true);
      else setError(r.error);
    });
  }

  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
        <p className="font-medium">🧭 Goal phase</p>
        <div className="space-y-2">
          {(["bulk", "recomp"] as Fase[]).map((f) => (
            <label key={f} className={`flex cursor-pointer items-start gap-3 rounded-xl p-3 text-sm ${p.fase === f ? "bg-emerald-500/15 ring-1 ring-emerald-400/40" : "bg-white/5"}`}>
              <input type="radio" name="fase" checked={p.fase === f} onChange={() => ubah("fase", f)} className="mt-0.5 h-5 w-5 accent-emerald-500" />
              <span>
                <span className="font-medium">{LABEL_FASE[f]}</span>
                <span className="block text-xs text-slate-400">{KET_FASE[f]}</span>
              </span>
            </label>
          ))}
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
        <p className="font-medium">🍽️ Nutrition targets</p>
        <Stepper label={`Calories (${LABEL_FASE[p.fase].toLowerCase()})`} unit="kcal" value={p.targetKcal} step={50} min={1800} max={4500} onChange={(n) => ubah("targetKcal", Math.round(n))} />
        <Stepper label="Maintenance calories (Ramadan)" unit="kcal" value={p.kcalMaintenance} step={50} min={1800} max={4500} onChange={(n) => ubah("kcalMaintenance", Math.round(n))} />
        <Stepper label="Protein" unit="g" value={p.targetProteinG} step={5} min={60} max={300} onChange={(n) => ubah("targetProteinG", Math.round(n))} />
        <p className="text-xs text-slate-500">This calorie target auto-adjusts every Sunday night (±150 kcal) based on your 7-day weight trend{p.fase === "recomp" ? ": down if the weight keeps creeping up, up if it drops too fast" : ""}.</p>
      </section>

      <section className="space-y-4 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
        <p className="font-medium">🎯 Goals and training</p>
        <Stepper label={p.fase === "recomp" ? "Weight to hold (±1 kg)" : "Main goal weight"} unit="kg" value={p.targetWeightKg} step={0.5} min={40} max={150} onChange={(n) => ubah("targetWeightKg", n)} />
        <Stepper label="Next goal (after Eid)" unit="kg" value={p.stretchTargetKg} step={0.5} min={40} max={150} onChange={(n) => ubah("stretchTargetKg", n)} />
        <div>
          <p className="mb-1.5 text-xs uppercase tracking-wide text-slate-400">Sessions per week</p>
          <div className="grid grid-cols-5 gap-2">
            {[2, 3, 4, 5, 6].map((n) => (
              <button key={n} onClick={() => ubah("sessionsPerWeek", n)} className={`rounded-xl py-3 font-medium ${p.sessionsPerWeek === n ? "bg-emerald-500 text-emerald-950" : "bg-white/10"}`}>
                {n}x
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-slate-500">Used for the consistency score and streak in the weekly report.</p>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
        <p className="font-medium">🌙 Ramadan mode</p>
        <div className="space-y-2">
          {MODE.map((m) => (
            <label key={m.nilai} className={`flex cursor-pointer items-start gap-3 rounded-xl p-3 text-sm ${p.ramadanOverride === m.nilai ? "bg-emerald-500/15 ring-1 ring-emerald-400/40" : "bg-white/5"}`}>
              <input type="radio" name="ramadan" checked={p.ramadanOverride === m.nilai} onChange={() => ubah("ramadanOverride", m.nilai)} className="mt-0.5 h-5 w-5 accent-emerald-500" />
              <span>
                <span className="font-medium">{m.judul}</span>
                <span className="block text-xs text-slate-400">{m.ket}</span>
              </span>
            </label>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs text-slate-400">
            First fasting day
            <input type="date" value={p.ramadanStart} onChange={(e) => ubah("ramadanStart", e.target.value)} className="mt-1 w-full rounded-xl bg-black/30 px-3 py-3 text-sm text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60" />
          </label>
          <label className="block text-xs text-slate-400">
            Eid day
            <input type="date" value={p.lebaranDate} onChange={(e) => ubah("lebaranDate", e.target.value)} className="mt-1 w-full rounded-xl bg-black/30 px-3 py-3 text-sm text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60" />
          </label>
        </div>
        <p className="text-xs text-slate-500">The government sets the official dates, so change them any time. When on: calories switch to maintenance, training volume drops, cardio maxes at 15 minutes, and calories aren’t auto-adjusted.</p>
      </section>

      {error && <p className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</p>}
      {tersimpan && <p className="rounded-xl bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">✅ Settings saved</p>}

      <button disabled={pending} onClick={simpan} className="w-full rounded-2xl bg-emerald-500 px-5 py-4 text-lg font-semibold text-emerald-950 active:scale-[0.98] disabled:opacity-60">
        {pending ? "Saving…" : "Save settings"}
      </button>
    </div>
  );
}
