"use client";

import { useRef, useState, useTransition } from "react";
import { IKON_METODE, LABEL_METODE, METODE, type Metode } from "@/lib/finance/metode.ts";
import { perkecilFoto } from "../_components/perkecilFoto.ts";
import { bacaStrukApp, batalStrukApp, simpanStrukApp, type StrukBaca } from "./strukActions.ts";

type Tahap = "diam" | "membaca" | "periksa";
type Baca = Extract<StrukBaca, { ok: true }>;
export type PilihanAkun = { id: number; nama: string; paylater: boolean };
export type PilihanKat = { id: number; label: string };

const chip = (aktif: boolean) => `rounded-full px-3.5 py-2 text-sm ${aktif ? "bg-emerald-500 font-semibold text-emerald-950" : "bg-white/10 text-slate-200"}`;

export function FotoStruk({ akun, kategori, hariIni }: { akun: PilihanAkun[]; kategori: PilihanKat[]; hariIni: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [tahap, setTahap] = useState<Tahap>("diam");
  const [hasil, setHasil] = useState<Baca | null>(null);
  const [jumlah, setJumlah] = useState("");
  const [catatan, setCatatan] = useState("");
  const [tanggal, setTanggal] = useState(hariIni);
  const [kategoriId, setKategoriId] = useState<number | null>(null);
  const [akunId, setAkunId] = useState<number | null>(null);
  const [metode, setMetode] = useState<Metode | null>(null);
  const [pesan, setPesan] = useState<{ jenis: "error" | "ok"; teks: string } | null>(null);
  const [pending, start] = useTransition();

  async function pilihFoto(file: File | undefined) {
    if (!file) return;
    setPesan(null);
    setTahap("membaca");
    try {
      const kecil = await perkecilFoto(file, 1600, "struk.jpg");
      const fd = new FormData();
      fd.set("foto", kecil);
      const r = await bacaStrukApp(fd);
      if (!r.ok) {
        setPesan({ jenis: "error", teks: r.error });
        setTahap("diam");
        return;
      }
      setHasil(r);
      setJumlah(String(r.jumlah));
      setCatatan(r.catatan);
      setTanggal(r.tanggal);
      setKategoriId(r.kategoriId);
      setAkunId(r.akunId);
      setMetode(r.metode);
      setTahap("periksa");
    } catch {
      setPesan({ jenis: "error", teks: "Couldn’t process that photo. Try another one." });
      setTahap("diam");
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  function batal() {
    const path = hasil?.fotoPath ?? null;
    setTahap("diam");
    setHasil(null);
    if (path) void batalStrukApp(path);
  }

  function simpan() {
    if (!hasil || akunId == null) return;
    setPesan(null);
    start(async () => {
      const r = await simpanStrukApp({ fotoPath: hasil.fotoPath, jumlah, catatan, tanggal, kategoriId, akunId, metode });
      if (!r.ok) {
        setPesan({ jenis: "error", teks: r.error });
        return;
      }
      setPesan({ jenis: "ok", teks: "✅ Saved. It’s in the list below." });
      setTahap("diam");
      setHasil(null);
    });
  }

  const field = "mt-1 w-full rounded-xl bg-black/30 px-3 py-2.5 text-base text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60";

  return (
    <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <p className="font-medium">📷 Add from a receipt or payment proof</p>

      {tahap === "diam" && (
        <>
          <p className="text-xs text-slate-400">Pick a photo of a receipt, a QRIS payment screen, or a transfer proof. I read the total, you check it and choose how you paid before saving.</p>
          <input ref={input} type="file" accept="image/*" onChange={(e) => pilihFoto(e.target.files?.[0])} className="hidden" id="foto-struk" />
          <label htmlFor="foto-struk" className="block cursor-pointer rounded-xl bg-white/10 px-4 py-3.5 text-center font-medium active:bg-white/20">
            Choose photo
          </label>
        </>
      )}

      {tahap === "membaca" && <p className="animate-pulse py-4 text-center text-sm text-slate-300">Reading the receipt…</p>}

      {tahap === "periksa" && hasil && (
        <div className="space-y-4">
          {hasil.keyakinan !== "tinggi" && (
            <p className="rounded-xl bg-amber-400/10 p-3 text-xs text-amber-100">
              {hasil.keyakinan === "rendah" ? "Low" : "Medium"} confidence on the total. Compare it with the photo before saving.
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-xs text-slate-400">
              Amount (Rp)
              <input value={jumlah} onChange={(e) => setJumlah(e.target.value)} inputMode="decimal" className={field} />
            </label>
            <label className="block text-xs text-slate-400">
              Date
              <input type="date" value={tanggal} max={hariIni} onChange={(e) => setTanggal(e.target.value)} className={field} />
            </label>
          </div>
          <label className="block text-xs text-slate-400">
            What it was
            <input value={catatan} onChange={(e) => setCatatan(e.target.value)} maxLength={120} className={field} />
          </label>
          <label className="block text-xs text-slate-400">
            Category
            <select value={kategoriId ?? ""} onChange={(e) => setKategoriId(e.target.value ? Number(e.target.value) : null)} className={field}>
              <option value="">Uncategorized</option>
              {kategori.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>

          <div>
            <p className="mb-1.5 text-xs text-slate-400">Paid from</p>
            <div className="flex flex-wrap gap-2">
              {akun.map((a) => (
                <button key={a.id} onClick={() => setAkunId(a.id)} className={chip(akunId === a.id)}>
                  {a.paylater ? "💳" : "🏦"} {a.nama}
                </button>
              ))}
            </div>
            {hasil.metodeTeks && <p className="mt-1.5 text-xs text-slate-500">The receipt says: “{hasil.metodeTeks}”</p>}
          </div>

          <div>
            <p className="mb-1.5 text-xs text-slate-400">How you paid</p>
            <div className="flex flex-wrap gap-2">
              {METODE.map((m) => (
                <button key={m} onClick={() => setMetode(metode === m ? null : m)} className={chip(metode === m)}>
                  {IKON_METODE[m]} {LABEL_METODE[m]}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button disabled={pending || akunId == null} onClick={simpan} className="rounded-xl bg-emerald-500 py-3.5 font-semibold text-emerald-950 active:scale-[0.98] disabled:opacity-60">
              {pending ? "Saving…" : "✅ Save"}
            </button>
            <button disabled={pending} onClick={batal} className="rounded-xl bg-white/10 py-3.5 disabled:opacity-60">
              Cancel
            </button>
          </div>
        </div>
      )}

      {pesan && <p className={`rounded-xl px-3 py-2.5 text-sm ${pesan.jenis === "error" ? "bg-red-500/10 text-red-200" : "bg-emerald-500/10 text-emerald-200"}`}>{pesan.teks}</p>}
    </section>
  );
}
