"use client";

import { useState, useTransition } from "react";
import { POLA_GAJI } from "@/lib/finance/alokasi.ts";
import { bacaRp, fmtRp } from "@/lib/finance/uang.ts";
import { catatPemasukanApp } from "./actions.ts";

export type AkunGaji = { id: number; nama: string; kas: boolean };
export type SumberOpsi = { id: number; nama: string; icon: string };

const BARU = -1;
const input = "mt-1 w-full rounded-xl bg-black/30 px-3 py-2.5 text-sm text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60";

/** Catat pemasukan (gaji, jualan, kerjaan sampingan) ke satu rekening, lalu boleh dibagi ke rekening lain. */
export function FormPemasukan({ akun, sumber, utamaId, hariIni, gajiBiasa, terbuka = false }: { akun: AkunGaji[]; sumber: SumberOpsi[]; utamaId: number; hariIni: string; gajiBiasa: number | null; terbuka?: boolean }) {
  const gajiId = sumber.find((s) => POLA_GAJI.test(s.nama))?.id ?? sumber[0]?.id ?? BARU;
  const [sumberId, setSumberId] = useState<number>(gajiId);
  const [sumberBaru, setSumberBaru] = useState("");
  const [jumlah, setJumlah] = useState("");
  const [tanggal, setTanggal] = useState(hariIni);
  const [catatan, setCatatan] = useState("");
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
  const adalahGaji = sumberId !== BARU && POLA_GAJI.test(sumber.find((s) => s.id === sumberId)?.nama ?? "");
  const siap = total > 0 && tinggal >= 0 && (sumberId !== BARU || sumberBaru.trim() !== "");

  return (
    <details open={terbuka} className="rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <summary className="cursor-pointer text-sm font-medium">➕ Add income (salary, freelance, sales…)</summary>
      <div className="mt-3 space-y-3">
        <p className="text-xs text-slate-400">Everything you earn counts as income of the month, with each source listed separately below. The money lands in one account; you can move parts of it to other accounts right away (that is not spending).</p>
        <label className="block text-xs text-slate-400">
          From
          <select value={sumberId} onChange={(e) => setSumberId(Number(e.target.value))} className={input}>
            {sumber.map((s) => (
              <option key={s.id} value={s.id}>
                {s.icon} {s.nama}
              </option>
            ))}
            <option value={BARU}>➕ New source…</option>
          </select>
        </label>
        {sumberId === BARU && <input value={sumberBaru} onChange={(e) => setSumberBaru(e.target.value)} maxLength={30} placeholder="Name, e.g. Course sales" className={input} />}
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-xs text-slate-400">
            Amount (Rp)
            <input value={jumlah} onChange={(e) => setJumlah(e.target.value)} inputMode="decimal" placeholder="15jt" className={input} />
          </label>
          <label className="block text-xs text-slate-400">
            Date
            <input type="date" value={tanggal} max={hariIni} onChange={(e) => setTanggal(e.target.value)} className={input} />
          </label>
        </div>
        <label className="block text-xs text-slate-400">
          Note (optional)
          <input value={catatan} onChange={(e) => setCatatan(e.target.value)} maxLength={80} placeholder="e.g. app for a coworker" className={input} />
        </label>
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
          <p className="text-xs text-slate-400">Move to… (optional)</p>
          {lain.map((a) => (
            <label key={a.id} className="flex items-center justify-between gap-3 text-sm">
              <span>
                {a.kas ? "👛" : "🏦"} {a.nama}
              </span>
              <input value={bagi[a.id] ?? ""} onChange={(e) => setBagi((b) => ({ ...b, [a.id]: e.target.value }))} inputMode="decimal" placeholder="0" className="w-32 rounded-xl bg-black/30 px-3 py-2 text-right text-sm text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60" />
            </label>
          ))}
          <p className={`border-t border-white/10 pt-2 text-sm ${tinggal < 0 ? "text-red-300" : "text-slate-300"}`}>
            {tinggal < 0 ? `You moved ${fmtRp(-tinggal)} more than you received` : `Stays in ${dest?.nama ?? "that account"}: ${fmtRp(tinggal)}`}
          </p>
        </div>
        {adalahGaji && (
          <label className="flex items-start gap-2 text-xs text-slate-300">
            <input type="checkbox" checked={ingat} onChange={(e) => setIngat(e.target.checked)} className="mt-0.5 size-4 accent-emerald-500" />
            <span>Remember {total > 0 ? fmtRp(total) : "this"} as my usual monthly salary (used to plan budgets before it arrives{gajiBiasa ? `, now ${fmtRp(gajiBiasa)}` : ""}).</span>
          </label>
        )}
        {info && <p className={`text-sm ${info.ok ? "text-emerald-300" : "text-red-300"}`}>{info.teks}</p>}
        <button
          disabled={pending || !siap}
          onClick={() =>
            start(async () => {
              const r = await catatPemasukanApp({
                jumlah,
                tanggal,
                akunId: masukKe,
                sumberId: sumberId === BARU ? null : sumberId,
                sumberBaru: sumberId === BARU ? sumberBaru : "",
                catatan,
                bagi: lain.map((a) => ({ akunId: a.id, jumlah: bagi[a.id] ?? "" })).filter((b) => b.jumlah.trim() !== ""),
                jadikanGajiBulanan: adalahGaji && ingat,
              });
              setInfo(r.ok ? { ok: true, teks: `✅ ${r.pesan ?? "Saved"}` } : { ok: false, teks: r.error });
              if (r.ok) {
                setJumlah("");
                setCatatan("");
                setBagi({});
                setSumberBaru("");
              }
            })
          }
          className="w-full rounded-xl bg-emerald-500 py-3 font-semibold text-emerald-950 active:scale-[0.98] disabled:opacity-50"
        >
          {pending ? "…" : "Add income"}
        </button>
      </div>
    </details>
  );
}
