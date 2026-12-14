"use client";

import { useState, useTransition } from "react";
import { bacaRp, fmtRp } from "@/lib/finance/uang.ts";
import { catatGajiApp } from "./actions.ts";

export type AkunGaji = { id: number; nama: string; kas: boolean };

const input = "mt-1 w-full rounded-xl bg-black/30 px-3 py-2.5 text-sm text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60";

/** Catat gaji masuk ke satu rekening, lalu bagi ke rekening lain (transfer). */
export function FormGaji({ akun, utamaId, hariIni, gajiBiasa }: { akun: AkunGaji[]; utamaId: number; hariIni: string; gajiBiasa: number | null }) {
  const [jumlah, setJumlah] = useState("");
  const [tanggal, setTanggal] = useState(hariIni);
  const [masukKe, setMasukKe] = useState(utamaId);
  const [bagi, setBagi] = useState<Record<number, string>>({});
  const [ingat, setIngat] = useState(true);
  const [pending, start] = useTransition();
  const [info, setInfo] = useState<{ ok: boolean; teks: string } | null>(null);

  const total = bacaRp(jumlah) ?? 0;
  const lain = akun.filter((a) => a.id !== masukKe);
  const terbagi = lain.reduce((t, a) => t + (bacaRp(bagi[a.id] ?? "") ?? 0), 0);
  const tinggal = total - terbagi;
  const dest = akun.find((a) => a.id === masukKe);

  return (
    <details className="rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <summary className="cursor-pointer text-sm font-medium">💰 Payday: log salary and split it across accounts</summary>
      <div className="mt-3 space-y-3">
        <p className="text-xs text-slate-400">The salary lands in one account, then the parts you assign are moved to your other accounts (nothing counts as spending). Each account’s balance then shows what is really there.</p>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-xs text-slate-400">
            Salary (Rp)
            <input value={jumlah} onChange={(e) => setJumlah(e.target.value)} inputMode="decimal" placeholder="15jt" className={input} />
          </label>
          <label className="block text-xs text-slate-400">
            Date
            <input type="date" value={tanggal} max={hariIni} onChange={(e) => setTanggal(e.target.value)} className={input} />
          </label>
        </div>
        <label className="block text-xs text-slate-400">
          Lands in
          <select value={masukKe} onChange={(e) => setMasukKe(Number(e.target.value))} className={input}>
            {akun.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nama}
              </option>
            ))}
          </select>
        </label>
        <div className="space-y-2 rounded-xl bg-black/20 p-3">
          <p className="text-xs text-slate-400">Move to…</p>
          {lain.map((a) => (
            <label key={a.id} className="flex items-center justify-between gap-3 text-sm">
              <span>{a.kas ? "👛" : "🏦"} {a.nama}</span>
              <input value={bagi[a.id] ?? ""} onChange={(e) => setBagi((b) => ({ ...b, [a.id]: e.target.value }))} inputMode="decimal" placeholder="0" className="w-32 rounded-xl bg-black/30 px-3 py-2 text-right text-sm text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60" />
            </label>
          ))}
          <p className={`border-t border-white/10 pt-2 text-sm ${tinggal < 0 ? "text-red-300" : "text-slate-300"}`}>
            {tinggal < 0 ? `You assigned ${fmtRp(-tinggal)} more than the salary` : `Stays in ${dest?.nama ?? "that account"}: ${fmtRp(tinggal)}`}
          </p>
        </div>
        <label className="flex items-start gap-2 text-xs text-slate-300">
          <input type="checkbox" checked={ingat} onChange={(e) => setIngat(e.target.checked)} className="mt-0.5 size-4 accent-emerald-500" />
          <span>Remember {total > 0 ? fmtRp(total) : "this"} as my usual monthly income (used to plan budgets{gajiBiasa ? `, now ${fmtRp(gajiBiasa)}` : ""}).</span>
        </label>
        {info && <p className={`text-sm ${info.ok ? "text-emerald-300" : "text-red-300"}`}>{info.teks}</p>}
        <button
          disabled={pending || total <= 0 || tinggal < 0}
          onClick={() =>
            start(async () => {
              const r = await catatGajiApp({ jumlah, tanggal, akunId: masukKe, bagi: lain.map((a) => ({ akunId: a.id, jumlah: bagi[a.id] ?? "" })).filter((b) => b.jumlah.trim() !== ""), jadikanGajiBulanan: ingat });
              setInfo(r.ok ? { ok: true, teks: `✅ ${r.pesan ?? "Saved"}` } : { ok: false, teks: r.error });
              if (r.ok) {
                setJumlah("");
                setBagi({});
              }
            })
          }
          className="w-full rounded-xl bg-emerald-500 py-3 font-semibold text-emerald-950 active:scale-[0.98] disabled:opacity-50"
        >
          {pending ? "…" : "Log salary and split"}
        </button>
      </div>
    </details>
  );
}
