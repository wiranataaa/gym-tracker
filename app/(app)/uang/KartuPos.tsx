"use client";

import { useState, useTransition } from "react";
import type { PosBudget } from "@/lib/finance/budget.ts";
import { fmtRp } from "@/lib/finance/uang.ts";
import { aturBudgetBulanApp, sembunyikanPosApp, ubahNamaPosApp } from "./actions.ts";
import { labelBulan } from "./util.ts";

export type KartuPosData = {
  kategoriId: number;
  nama: string;
  icon: string;
  tetap: boolean;
  mingguan: boolean;
  /** null = pos ini belum punya budget */
  pos: PosBudget | null;
  terpakaiBulan: number;
};

const WARNA = { aman: "bg-emerald-400", hampir: "bg-amber-400", lewat: "bg-red-400" } as const;
const TEKS = { aman: "text-emerald-300", hampir: "text-amber-200", lewat: "text-red-300" } as const;

export function KartuPos({ d, bulan, mulai = 1 }: { d: KartuPosData; bulan: string; mulai?: number }) {
  const p = d.pos;
  const [edit, setEdit] = useState(false);
  const [nilai, setNilai] = useState(p ? String(p.budget) : "");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [ganti, setGanti] = useState(false);
  const [namaBaru, setNamaBaru] = useState(d.nama);

  const simpanNama = () => {
    setError(null);
    start(async () => {
      const r = await ubahNamaPosApp(d.kategoriId, namaBaru);
      if (!r.ok) setError(r.error);
      else setGanti(false);
    });
  };

  const formNama = ganti && (
    <div className="mt-3 space-y-1.5">
      <div className="flex gap-2">
        <input value={namaBaru} onChange={(e) => setNamaBaru(e.target.value)} onKeyDown={(e) => e.key === "Enter" && simpanNama()} maxLength={30} placeholder="New name" className="min-w-0 flex-1 rounded-xl bg-black/30 px-3 py-2.5 text-sm text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60" />
        <button disabled={pending || !namaBaru.trim() || namaBaru.trim() === d.nama} onClick={simpanNama} className="rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-emerald-950 disabled:opacity-50">
          {pending ? "…" : "Rename"}
        </button>
      </div>
      <p className="text-xs text-slate-500">Past entries move to the new name too. The bot still understands the old name.</p>
      {error && <p className="text-sm text-red-300">{error}</p>}
    </div>
  );

  const simpan = () => {
    setError(null);
    start(async () => {
      const r = await aturBudgetBulanApp(bulan, d.kategoriId, nilai);
      if (!r.ok) setError(r.error);
      else setEdit(false);
    });
  };

  const form = edit && (
    <div className="mt-3 space-y-1.5">
      <div className="flex gap-2">
        <input value={nilai} onChange={(e) => setNilai(e.target.value)} inputMode="decimal" placeholder="monthly budget, e.g. 2jt (empty = none)" className="min-w-0 flex-1 rounded-xl bg-black/30 px-3 py-2.5 text-sm text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60" />
        <button disabled={pending} onClick={simpan} className="rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-emerald-950 disabled:opacity-50">
          {pending ? "…" : "Save"}
        </button>
      </div>
      <p className="text-xs text-slate-500">Applies from {labelBulan(bulan, mulai)} and stays the same in later months until you change it.</p>
      {error && <p className="text-sm text-red-300">{error}</p>}
    </div>
  );

  if (!p) {
    return (
      <div className="rounded-2xl border border-dashed border-white/10 p-4">
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="min-w-0 truncate">
            {d.nama}
          </span>
          <span className="flex shrink-0 gap-3 text-xs text-slate-400">
            <button onClick={() => { setGanti(!ganti); setNamaBaru(d.nama); setError(null); }} className="underline">
              {ganti ? "Close" : "Rename"}
            </button>
            <button onClick={() => setEdit(!edit)} className="underline">
              {edit ? "Close" : "Set budget"}
            </button>
          </span>
        </div>
        {formNama}
        {edit && d.terpakaiBulan === 0 && (
          <button
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await sembunyikanPosApp(d.kategoriId);
                if (!r.ok) setError(r.error);
              })
            }
            className="mt-2 text-xs text-slate-500 underline"
          >
            Hide this category
          </button>
        )}
        <p className="mt-1 text-xs text-slate-500">{d.terpakaiBulan > 0 ? `Spent ${fmtRp(d.terpakaiBulan)} here, no budget yet` : "No budget yet"}</p>
        {form}
      </div>
    );
  }

  const lewat = p.status === "lewat";
  const lebar = Math.min(100, p.persen);
  const label = p.tetap ? (p.lunas ? "Paid" : lewat ? "Over" : "Not paid yet") : lewat ? "Over budget" : p.status === "hampir" ? "Close to limit" : "On track";

  return (
    <div className="rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0 truncate text-sm font-medium">
          {d.nama}
        </span>
        <span className={`shrink-0 rounded-full bg-white/10 px-2.5 py-0.5 text-xs ${p.tetap && !p.lunas && !lewat ? "text-sky-200" : TEKS[p.status]}`}>{label}</span>
      </div>

      <p className={`mt-2 text-2xl font-semibold ${lewat ? "text-red-300" : ""}`}>
        {p.tetap ? (p.lunas ? fmtRp(p.terpakai) : lewat ? `${fmtRp(-p.sisa)} over` : `${fmtRp(p.sisa)} to pay`) : lewat ? `${fmtRp(-p.sisa)} over` : `${fmtRp(p.sisa)} left`}
      </p>
      <div className="mt-2 h-3 overflow-hidden rounded-full bg-white/10">
        <div className={`h-full rounded-full ${p.tetap && !p.lunas && !lewat ? "bg-sky-400" : WARNA[p.status]}`} style={{ width: `${lebar}%` }} />
      </div>
      <p className="mt-1.5 text-xs text-slate-400">
        {fmtRp(p.terpakai)} of {fmtRp(p.budget)} · {p.persen}%
        {p.perHari != null && ` · about ${fmtRp(p.perHari)}/day for the rest of the month`}
      </p>
      {p.cepat && <p className="mt-1 text-xs text-amber-200">Spending faster than the month allows</p>}

      {p.minggu && (
        <div className="mt-3 rounded-xl bg-black/20 p-3">
          <div className="flex items-baseline justify-between text-xs">
            <span className="text-slate-300">This week</span>
            <span className={p.minggu.sisa < 0 ? "text-red-300" : "text-slate-300"}>{p.minggu.sisa >= 0 ? `${fmtRp(p.minggu.sisa)} left` : `${fmtRp(-p.minggu.sisa)} over`}</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10">
            <div className={`h-full rounded-full ${p.minggu.sisa < 0 ? "bg-red-400" : p.minggu.persen >= 80 ? "bg-amber-400" : "bg-emerald-400"}`} style={{ width: `${Math.min(100, p.minggu.persen)}%` }} />
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {fmtRp(p.minggu.terpakai)} of {fmtRp(p.minggu.budget)} weekly allowance (Mon–Sun)
          </p>
        </div>
      )}

      <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
        <span>{p.dariBulan !== bulan ? `Carried over from ${labelBulan(p.dariBulan, mulai)}` : "Set for this month"}</span>
        <span className="flex gap-3">
          <button onClick={() => { setGanti(!ganti); setNamaBaru(d.nama); setError(null); }} className="underline">
            {ganti ? "Close" : "Rename"}
          </button>
          <button onClick={() => setEdit(!edit)} className="underline">
            {edit ? "Close" : "Change budget"}
          </button>
        </span>
      </div>
      {formNama}
      {form}
    </div>
  );
}
