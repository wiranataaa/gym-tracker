"use client";

import { useState, useTransition } from "react";
import { catatBelanjaApp } from "./actions.ts";

export type SumberDana = { id: number; nama: string; paylater: boolean };
export type KategoriPilih = { id: number; label: string };

const input = "mt-1 w-full rounded-xl bg-black/30 px-3 py-3 text-base text-slate-100 outline-none ring-1 ring-white/10 placeholder:text-slate-600 focus:ring-emerald-400/60";

/** Catat belanja tanpa struk: isi jumlah, buat apa, kategori, dan WAJIB pilih dibayar pakai apa. */
export function FormBelanja({ akun, kategori, hariIni }: { akun: SumberDana[]; kategori: KategoriPilih[]; hariIni: string }) {
  const [jumlah, setJumlah] = useState("");
  const [catatan, setCatatan] = useState("");
  const [kategoriId, setKategoriId] = useState<number | "">("");
  const [akunId, setAkunId] = useState<number | "">("");
  const [tanggal, setTanggal] = useState(hariIni);
  const [tenor, setTenor] = useState(1);
  const [pending, start] = useTransition();
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null);

  const dipilih = akun.find((a) => a.id === akunId);
  const lengkap = jumlah.trim() !== "" && kategoriId !== "" && akunId !== "";

  function simpan() {
    if (!lengkap || pending) return;
    setPesan(null);
    start(async () => {
      const r = await catatBelanjaApp({ jumlah, catatan, akunId: Number(akunId), kategoriId: Number(kategoriId), tanggal, tenor: dipilih?.paylater ? tenor : 1 });
      if (!r.ok) return setPesan({ ok: false, teks: r.error });
      setPesan({ ok: true, teks: r.pesan ?? "Saved." });
      setJumlah("");
      setCatatan("");
      setKategoriId("");
      setAkunId("");
      setTenor(1);
    });
  }

  return (
    <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <p className="font-medium">Add spending</p>
      <label className="block text-xs text-slate-400">
        Amount
        <input value={jumlah} onChange={(e) => setJumlah(e.target.value)} inputMode="decimal" placeholder="e.g. 300rb or 300.000" className={input} />
      </label>
      <label className="block text-xs text-slate-400">
        What was it (optional)
        <input value={catatan} onChange={(e) => setCatatan(e.target.value)} maxLength={80} placeholder="e.g. new shirt" className={input} />
      </label>
      <label className="block text-xs text-slate-400">
        Category
        <select value={kategoriId} onChange={(e) => setKategoriId(e.target.value ? Number(e.target.value) : "")} className={input}>
          <option value="">Choose…</option>
          {kategori.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <div>
        <p className="mb-1.5 text-xs text-slate-400">Paid with</p>
        <div className="flex flex-wrap gap-1.5">
          {akun.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setAkunId(a.id)}
              className={`rounded-full px-3.5 py-2 text-sm ${akunId === a.id ? "bg-emerald-400/15 text-emerald-200 ring-1 ring-emerald-300/40" : "bg-white/5 text-slate-400"}`}
            >
              {a.nama}
            </button>
          ))}
        </div>
      </div>
      {dipilih?.paylater && (
        <label className="block text-xs text-slate-400">
          Pay over
          <select value={tenor} onChange={(e) => setTenor(Number(e.target.value))} className={input}>
            {[1, 2, 3, 4, 5, 6, 9, 12, 18, 24].map((n) => (
              <option key={n} value={n}>
                {n === 1 ? "1 month (pay in full)" : `${n} months`}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-slate-500">Counts as spending now and adds to your {dipilih.nama} debt. Your bank balance changes only when you pay the bill.</span>
        </label>
      )}
      <label className="block text-xs text-slate-400">
        Date
        <input type="date" value={tanggal} max={hariIni} onChange={(e) => setTanggal(e.target.value)} className={input} />
      </label>
      <button disabled={pending || !lengkap} onClick={simpan} className="w-full rounded-xl bg-emerald-500 py-3.5 font-semibold text-emerald-950 active:scale-[0.98] disabled:opacity-50">
        {pending ? "Saving…" : "Save spending"}
      </button>
      {!lengkap && <p className="text-xs text-slate-500">Fill in the amount, category, and what you paid with.</p>}
      {pesan && <p className={`text-sm ${pesan.ok ? "text-emerald-300" : "text-red-300"}`}>{pesan.teks}</p>}
    </section>
  );
}
