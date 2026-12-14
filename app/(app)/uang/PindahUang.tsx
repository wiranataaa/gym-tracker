"use client";

import { useState, useTransition } from "react";
import { IKON_FUNGSI, type Fungsi } from "@/lib/finance/metode.ts";
import { pindahUangApp } from "./actions.ts";

export type AkunPindah = { id: number; nama: string; paylater: boolean; fungsi: Fungsi; kas?: boolean };
export type GoalPindah = { id: number; nama: string; icon: string; akunId: number | null };

export function PindahUang({ akun, goals }: { akun: AkunPindah[]; goals: GoalPindah[] }) {
  const [dari, setDari] = useState<number | "">(akun.find((a) => !a.paylater && a.fungsi === "daily")?.id ?? "");
  const [ke, setKe] = useState<number | "">("");
  const [jumlah, setJumlah] = useState("");
  const [goalId, setGoalId] = useState<number | "">("");
  const [pending, start] = useTransition();
  const [info, setInfo] = useState<{ ok: boolean; teks: string } | null>(null);

  const label = (a: AkunPindah) => `${a.paylater ? "💳" : a.kas ? "👛" : IKON_FUNGSI[a.fungsi]} ${a.nama}`;
  const sel = "mt-1 w-full rounded-xl bg-black/30 px-3 py-2.5 text-sm text-slate-100 outline-none ring-1 ring-white/10";

  function pilihKe(id: number | "") {
    setKe(id);
    // goal yang ditempel ke rekening tujuan langsung terpilih
    const g = goals.find((x) => id !== "" && x.akunId === id);
    setGoalId(g ? g.id : "");
  }

  return (
    <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <p className="font-medium">🔁 Move money</p>
      <p className="text-xs text-slate-400">Payday split, topping up savings, or paying a paylater. The total stays the same, just in a different account.</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-xs text-slate-400">
          From
          <select value={dari} onChange={(e) => setDari(e.target.value ? Number(e.target.value) : "")} className={sel}>
            <option value="">Pick…</option>
            {akun.filter((a) => !a.paylater).map((a) => (
              <option key={a.id} value={a.id}>
                {label(a)}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs text-slate-400">
          To
          <select value={ke} onChange={(e) => pilihKe(e.target.value ? Number(e.target.value) : "")} className={sel}>
            <option value="">Pick…</option>
            {akun.filter((a) => a.id !== dari).map((a) => (
              <option key={a.id} value={a.id}>
                {label(a)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <input value={jumlah} onChange={(e) => setJumlah(e.target.value)} inputMode="decimal" placeholder="Amount, e.g. 2jt" className="w-full rounded-xl bg-black/30 px-3 py-2.5 text-sm text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60" />
      {goals.length > 0 && (
        <label className="block text-xs text-slate-400">
          Also set it aside for a goal (optional)
          <select value={goalId} onChange={(e) => setGoalId(e.target.value ? Number(e.target.value) : "")} className={sel}>
            <option value="">No goal</option>
            {goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.icon} {g.nama}
              </option>
            ))}
          </select>
        </label>
      )}
      {info && <p className={`text-sm ${info.ok ? "text-emerald-300" : "text-red-300"}`}>{info.teks}</p>}
      <button
        disabled={pending || dari === "" || ke === "" || !jumlah.trim()}
        onClick={() =>
          start(async () => {
            const r = await pindahUangApp({ dari: Number(dari), ke: Number(ke), jumlah, goalId: goalId === "" ? null : Number(goalId) });
            if (r.ok) {
              setInfo({ ok: true, teks: `✅ ${r.pesan ?? "Moved"}` });
              setJumlah("");
            } else setInfo({ ok: false, teks: r.error });
          })
        }
        className="w-full rounded-xl bg-emerald-500 py-3 font-semibold text-emerald-950 active:scale-[0.98] disabled:opacity-50"
      >
        {pending ? "…" : "Move"}
      </button>
    </section>
  );
}
