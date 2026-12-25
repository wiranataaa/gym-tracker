"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { fmtRp } from "@/lib/finance/uang.ts";
import { perkecilFoto } from "../_components/perkecilFoto.ts";
import { catatBelanjaApp } from "./actions.ts";

export type SumberDana = { id: number; nama: string; paylater: boolean; /** utang paylater saat ini */ utang: number };
export type KategoriPilih = { id: number; label: string; /** pos ini tagihan paylater: memilihnya berarti membayar tagihan */ tagihanAkunId?: number };

const input = "mt-1 w-full rounded-xl bg-black/30 px-3 py-3 text-base text-slate-100 outline-none ring-1 ring-white/10 placeholder:text-slate-600 focus:ring-emerald-400/60";
const keping = (dipilih: boolean) => `rounded-full px-3.5 py-2 text-sm ${dipilih ? "bg-emerald-400/15 text-emerald-200 ring-1 ring-emerald-300/40" : "bg-white/5 text-slate-400"}`;

/**
 * Catat tanpa baca AI: belanja (pilih sumber dana), atau bayar tagihan paylater (transfer dari rekening, bukan
 * belanja baru). Keduanya bisa dilampiri foto bukti, yang hanya disimpan, tidak dibaca.
 */
export function FormBelanja({ akun, kategori, hariIni }: { akun: SumberDana[]; kategori: KategoriPilih[]; hariIni: string }) {
  const [mode, setMode] = useState<"belanja" | "bayar">("belanja");
  const [jumlah, setJumlah] = useState("");
  const [catatan, setCatatan] = useState("");
  const [kategoriId, setKategoriId] = useState<number | "">("");
  const [akunId, setAkunId] = useState<number | "">("");
  const [keAkunId, setKeAkunId] = useState<number | "">("");
  const [tanggal, setTanggal] = useState(hariIni);
  const [tenor, setTenor] = useState(1);
  const [foto, setFoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null);
  const pilihFile = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!foto) return setPreview(null);
    const url = URL.createObjectURL(foto);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [foto]);

  const bayar = mode === "bayar";
  const posTagihan = bayar ? undefined : akun.find((a) => a.id === kategori.find((c) => c.id === kategoriId)?.tagihanAkunId);
  const sumber = bayar || posTagihan ? akun.filter((a) => !a.paylater) : akun;
  const tagihan = akun.filter((a) => a.paylater);
  const dipilih = akun.find((a) => a.id === akunId);
  const tujuan = akun.find((a) => a.id === keAkunId);
  const lengkap = jumlah.trim() !== "" && akunId !== "" && (bayar ? keAkunId !== "" : kategoriId !== "");

  function buangFoto() {
    setFoto(null);
    if (pilihFile.current) pilihFile.current.value = "";
  }

  function gantiMode(m: "belanja" | "bayar") {
    setMode(m);
    setAkunId("");
    setKeAkunId("");
    setTenor(1);
    setPesan(null);
  }

  function simpan() {
    if (!lengkap || pending) return;
    setPesan(null);
    start(async () => {
      try {
        const fd = new FormData();
        fd.set("mode", mode);
        fd.set("jumlah", jumlah);
        fd.set("catatan", catatan);
        fd.set("akunId", String(akunId));
        fd.set("tanggal", tanggal);
        if (bayar) fd.set("keAkunId", String(keAkunId));
        else {
          fd.set("kategoriId", String(kategoriId));
          fd.set("tenor", String(dipilih?.paylater ? tenor : 1));
        }
        if (foto) fd.set("foto", await perkecilFoto(foto, 1600, "bukti.jpg"));
        const r = await catatBelanjaApp(fd);
        if (!r.ok) return setPesan({ ok: false, teks: r.error });
        setPesan({ ok: true, teks: r.pesan ?? "Saved." });
        setJumlah("");
        setCatatan("");
        setKategoriId("");
        setAkunId("");
        setKeAkunId("");
        setTenor(1);
        buangFoto();
      } catch {
        setPesan({ ok: false, teks: "Couldn’t save. Check your connection, or try another photo." });
      }
    });
  }

  return (
    <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-white/5 p-1 text-sm">
        {(
          [
            ["belanja", "Spending"],
            ["bayar", "Pay paylater bill"],
          ] as const
        ).map(([m, label]) => (
          <button key={m} type="button" onClick={() => gantiMode(m)} aria-pressed={mode === m} className={`rounded-lg py-2 ${mode === m ? "bg-white/15 font-medium" : "text-slate-400"}`}>
            {label}
          </button>
        ))}
      </div>
      {bayar && <p className="text-xs text-slate-500">Not new spending: it lowers your paylater debt and your bank balance. The purchases were already counted when you made them.</p>}

      {bayar && (
        <div>
          <p className="mb-1.5 text-xs text-slate-400">Which bill</p>
          <div className="flex flex-wrap gap-1.5">
            {tagihan.map((a) => (
              <button key={a.id} type="button" onClick={() => setKeAkunId(a.id)} className={keping(keAkunId === a.id)}>
                {a.nama}
              </button>
            ))}
          </div>
          {tujuan && (
            <p className="mt-1.5 text-xs text-slate-400">
              You owe {fmtRp(tujuan.utang)}.{" "}
              {tujuan.utang > 0 && (
                <button type="button" onClick={() => setJumlah(String(tujuan.utang))} className="text-emerald-300 underline">
                  Use that amount
                </button>
              )}
            </p>
          )}
        </div>
      )}

      <label className="block text-xs text-slate-400">
        Amount
        <input value={jumlah} onChange={(e) => setJumlah(e.target.value)} inputMode="decimal" placeholder="e.g. 300rb or 300.000" className={input} />
      </label>
      <label className="block text-xs text-slate-400">
        {bayar ? "Note (optional)" : "What was it (optional)"}
        <input value={catatan} onChange={(e) => setCatatan(e.target.value)} maxLength={80} placeholder={bayar ? "e.g. December bill" : "e.g. new shirt"} className={input} />
      </label>
      {!bayar && (
        <label className="block text-xs text-slate-400">
          Category
          <select
            value={kategoriId}
            onChange={(e) => {
              const id = e.target.value ? Number(e.target.value) : "";
              setKategoriId(id);
              // Pos tagihan tidak bisa dibayar pakai paylater
              if (kategori.find((c) => c.id === id)?.tagihanAkunId && dipilih?.paylater) setAkunId("");
            }}
            className={input}
          >
            <option value="">Choose…</option>
            {kategori.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {posTagihan && (
        <p className="rounded-xl bg-sky-400/10 px-3 py-2 text-xs text-sky-200">
          This is your {posTagihan.nama} bill, so it’s saved as a payment: your debt goes down ({fmtRp(posTagihan.utang)} now) and the budget is marked paid.
        </p>
      )}
      <div>
        <p className="mb-1.5 text-xs text-slate-400">{bayar || posTagihan ? "Paid from" : "Paid with"}</p>
        <div className="flex flex-wrap gap-1.5">
          {sumber.map((a) => (
            <button key={a.id} type="button" onClick={() => setAkunId(a.id)} className={keping(akunId === a.id)}>
              {a.nama}
            </button>
          ))}
        </div>
      </div>
      {!bayar && dipilih?.paylater && (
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

      <div>
        <input ref={pilihFile} type="file" accept="image/*" id="bukti-belanja" className="hidden" onChange={(e) => setFoto(e.target.files?.[0] ?? null)} />
        {foto ? (
          <div className="space-y-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {preview && <img src={preview} alt="Proof of payment" className="max-h-60 w-full rounded-xl bg-black/30 object-contain" />}
            <button type="button" onClick={buangFoto} className="text-xs text-slate-400 underline">
              Remove photo
            </button>
          </div>
        ) : (
          <label htmlFor="bukti-belanja" className="block cursor-pointer rounded-xl border border-dashed border-white/15 px-3 py-3 text-center text-sm text-slate-300 active:bg-white/10">
            Attach proof (optional, only stored, not read)
          </label>
        )}
      </div>

      <button disabled={pending || !lengkap} onClick={simpan} className="w-full rounded-xl bg-emerald-500 py-3.5 font-semibold text-emerald-950 active:scale-[0.98] disabled:opacity-50">
        {pending ? "Saving…" : bayar ? "Save payment" : "Save spending"}
      </button>
      {!lengkap && <p className="text-xs text-slate-500">{bayar ? "Choose the bill, the amount, and the account you paid from." : "Fill in the amount, category, and what you paid with."}</p>}
      {pesan && <p className={`text-sm ${pesan.ok ? "text-emerald-300" : "text-red-300"}`}>{pesan.teks}</p>}
    </section>
  );
}
