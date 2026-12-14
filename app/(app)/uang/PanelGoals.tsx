"use client";

import { useState, useTransition } from "react";
import { fmtRp } from "@/lib/finance/uang.ts";
import { buatGoalApp, hapusGoalApp, setoranApp, ubahGoalApp } from "./actions.ts";

export type GoalView = {
  id: number;
  nama: string;
  icon: string;
  target: number;
  terkumpul: number;
  persen: number;
  sisa: number;
  tercapai: boolean;
  isDone: boolean;
  deadline: string | null;
  deadlineLabel: string | null;
  bulanTersisa: number | null;
  perBulan: number | null;
  terlambat: boolean;
};

export function PanelGoals({ goals, perluPerBulan, rataTabungan }: { goals: GoalView[]; perluPerBulan: number; rataTabungan: number | null }) {
  const [tambah, setTambah] = useState(false);
  const aktif = goals.filter((g) => !g.isDone);
  const selesai = goals.filter((g) => g.isDone);
  return (
    <div className="space-y-2">
      {aktif.length === 0 && !tambah && <p className="rounded-2xl border border-white/5 bg-white/[0.04] p-4 text-sm text-slate-400">No goals yet. Add your first one: emergency fund, MacBook, holiday, wedding fund, new phone…</p>}
      {aktif.map((g) => (
        <KartuGoal key={`${g.id}-${g.terkumpul}-${g.target}-${g.deadline}`} g={g} />
      ))}
      {perluPerBulan > 0 && (
        <p className="px-1 text-sm text-slate-300">
          To hit every deadline you need about <b>{fmtRp(perluPerBulan)}</b> per month.
          {rataTabungan != null && (
            <span className="text-slate-400">
              {" "}
              You’ve been leaving about {fmtRp(rataTabungan)} per month ({rataTabungan >= perluPerBulan ? "enough ✅" : "not enough yet, so push the farthest deadline or trim spending"}).
            </span>
          )}
        </p>
      )}
      {tambah ? <FormGoal onSelesai={() => setTambah(false)} /> : (
        <button onClick={() => setTambah(true)} className="w-full rounded-xl bg-white/10 py-2.5 text-sm">
          ➕ Add goal
        </button>
      )}
      {selesai.length > 0 && (
        <details className="rounded-2xl border border-white/5 bg-white/[0.04] p-3 text-sm text-slate-400">
          <summary className="cursor-pointer">Done ({selesai.length})</summary>
          <div className="mt-2 space-y-1">
            {selesai.map((g) => (
              <p key={g.id}>
                {g.icon} {g.nama} · {fmtRp(g.target)}
              </p>
            ))}
          </div>
        </details>
      )}
      <p className="px-1 text-xs text-slate-500">
        Money you set aside stays in your accounts. Goals just track how much of it is “taken”, so “free money” = what you could spend without touching a goal. This is a tracker, not financial advice.
      </p>
    </div>
  );
}

function KartuGoal({ g }: { g: GoalView }) {
  const [jumlah, setJumlah] = useState("");
  const [atur, setAtur] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function jalan(fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Failed");
      else after?.();
    });
  }

  return (
    <section className="rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="font-medium">
          {g.icon} {g.nama}
        </p>
        <p className="shrink-0 text-sm text-slate-300">{g.persen}%</p>
      </div>
      <div className="mt-2 h-3 overflow-hidden rounded-full bg-white/10">
        <div className={`h-full rounded-full ${g.tercapai ? "bg-emerald-300" : "bg-emerald-400"}`} style={{ width: `${g.persen}%` }} />
      </div>
      <p className="mt-2 text-sm">
        <b>{fmtRp(g.terkumpul)}</b> <span className="text-slate-400">of {fmtRp(g.target)}</span>
      </p>
      <p className="text-xs text-slate-400">
        {g.tercapai
          ? "🎉 Reached!"
          : g.perBulan != null
            ? `${g.terlambat ? "Past the deadline. " : ""}Set aside ${fmtRp(g.perBulan)} per month for ${g.bulanTersisa} month${g.bulanTersisa === 1 ? "" : "s"} (until ${g.deadlineLabel})`
            : `${fmtRp(g.sisa)} to go · no deadline`}
      </p>
      <div className="mt-3 flex gap-2">
        <input value={jumlah} onChange={(e) => setJumlah(e.target.value)} inputMode="decimal" placeholder="amount, e.g. 1jt" className="min-w-0 flex-1 rounded-xl bg-black/30 px-3 py-2.5 text-sm text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60" />
        <button disabled={pending || !jumlah.trim()} onClick={() => jalan(() => setoranApp(g.id, jumlah, false), () => setJumlah(""))} className="rounded-xl bg-emerald-500 px-3 text-sm font-semibold text-emerald-950 disabled:opacity-50">
          {pending ? "…" : "+ Set aside"}
        </button>
        <button disabled={pending || !jumlah.trim()} onClick={() => jalan(() => setoranApp(g.id, jumlah, true), () => setJumlah(""))} className="rounded-xl bg-white/10 px-3 text-sm disabled:opacity-50">
          − Take out
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-red-300">{error}</p>}
      <button onClick={() => setAtur(!atur)} className="mt-2 text-xs text-slate-400 underline">
        {atur ? "Close" : "Edit goal"}
      </button>
      {atur && <FormGoal g={g} onSelesai={() => setAtur(false)} />}
    </section>
  );
}

function FormGoal({ g, onSelesai }: { g?: GoalView; onSelesai: () => void }) {
  const [nama, setNama] = useState(g?.nama ?? "");
  const [icon, setIcon] = useState(g?.icon ?? "🎯");
  const [target, setTarget] = useState(g ? String(g.target) : "");
  const [deadline, setDeadline] = useState(g?.deadline ?? "");
  const [selesai, setSelesai] = useState(g?.isDone ?? false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function simpan() {
    setError(null);
    start(async () => {
      const r = g ? await ubahGoalApp(g.id, { name: nama, icon, target, deadline, isDone: selesai }) : await buatGoalApp({ name: nama, icon, target, deadline });
      if (!r.ok) setError(r.error);
      else onSelesai();
    });
  }

  const input = "w-full rounded-xl bg-black/30 px-3 py-2.5 text-sm text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60";
  return (
    <div className="mt-3 space-y-2 rounded-2xl border border-white/5 bg-black/20 p-3">
      <div className="flex gap-2">
        <input value={icon} onChange={(e) => setIcon(e.target.value)} maxLength={4} className={`${input} !w-16 text-center`} aria-label="Icon" />
        <input value={nama} onChange={(e) => setNama(e.target.value)} maxLength={40} placeholder="Name, e.g. MacBook" className={input} />
      </div>
      <input value={target} onChange={(e) => setTarget(e.target.value)} inputMode="decimal" placeholder="Target, e.g. 25jt" className={input} />
      <label className="block text-xs text-slate-400">
        Deadline (optional)
        <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className={`${input} mt-1`} />
      </label>
      {g && (
        <label className="flex items-center gap-2 text-sm text-slate-300">
          <input type="checkbox" checked={selesai} onChange={(e) => setSelesai(e.target.checked)} /> Mark as done
        </label>
      )}
      {error && <p className="text-sm text-red-300">{error}</p>}
      <div className="flex gap-2">
        <button disabled={pending} onClick={simpan} className="flex-1 rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-emerald-950 disabled:opacity-50">
          {pending ? "…" : g ? "Save" : "Add goal"}
        </button>
        {g && (
          <button disabled={pending} onClick={() => confirm(`Delete “${g.nama}” and its set-aside history?`) && start(async () => { await hapusGoalApp(g.id); })} className="rounded-xl bg-red-500/15 px-4 text-sm text-red-200 disabled:opacity-50">
            Delete
          </button>
        )}
        <button onClick={onSelesai} className="rounded-xl bg-white/10 px-4 text-sm">
          Cancel
        </button>
      </div>
    </div>
  );
}
