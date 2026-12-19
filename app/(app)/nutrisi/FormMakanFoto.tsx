"use client";

import { useRef, useState } from "react";
import { perkecilFoto } from "../_components/perkecilFoto.ts";
import { hitungMakanFoto } from "./actions.ts";

// Foto makanan dari app (sama seperti kirim foto ke bot). Hasilnya muncul di daftar Meals sebagai draft, tinggal Save.
export function FormMakanFoto() {
  const kamera = useRef<HTMLInputElement>(null);
  const galeri = useRef<HTMLInputElement>(null);
  const [catatan, setCatatan] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState<{ jenis: "error" | "ok"; teks: string } | null>(null);

  async function pilihFoto(file: File | undefined) {
    if (!file || sibuk) return;
    setPesan(null);
    setSibuk(true);
    try {
      const kecil = await perkecilFoto(file, 1600, "makanan.jpg");
      const fd = new FormData();
      fd.set("foto", kecil);
      fd.set("catatan", catatan);
      const r = await hitungMakanFoto(fd);
      if (r.ok) {
        setCatatan("");
        setPesan({ jenis: "ok", teks: "Done. Check it in the Meals list above, then tap Save." });
      } else {
        setPesan({ jenis: "error", teks: r.error });
      }
    } catch {
      setPesan({ jenis: "error", teks: "Couldn’t process that photo. Try another one." });
    } finally {
      setSibuk(false);
      if (kamera.current) kamera.current.value = "";
      if (galeri.current) galeri.current.value = "";
    }
  }

  return (
    <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <p className="font-medium">Add a meal from a photo</p>

      {sibuk ? (
        <p className="animate-pulse py-4 text-center text-sm text-slate-300">Reading your meal, this takes a few seconds…</p>
      ) : (
        <>
          <input
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
            maxLength={200}
            placeholder="Optional note, e.g. 2 scoops of rice, no sugar in the tea"
            className="w-full rounded-xl bg-white/10 px-3 py-2.5 text-base placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-400/50"
          />
          <input ref={kamera} type="file" accept="image/*" capture="environment" onChange={(e) => pilihFoto(e.target.files?.[0])} className="hidden" id="foto-makan-kamera" />
          <input ref={galeri} type="file" accept="image/*" onChange={(e) => pilihFoto(e.target.files?.[0])} className="hidden" id="foto-makan-galeri" />
          <div className="grid grid-cols-2 gap-2">
            <label htmlFor="foto-makan-kamera" className="block cursor-pointer rounded-xl bg-emerald-500 px-4 py-3.5 text-center font-semibold text-emerald-950 active:scale-[0.98]">
              Take photo
            </label>
            <label htmlFor="foto-makan-galeri" className="block cursor-pointer rounded-xl bg-white/10 px-4 py-3.5 text-center font-medium active:bg-white/20">
              Choose photo
            </label>
          </div>
          <p className="text-xs text-slate-500">The note is optional, but it helps with portions and hidden things like oil or sugar.</p>
        </>
      )}

      {pesan && <p className={`rounded-xl px-3 py-2.5 text-sm ${pesan.jenis === "error" ? "bg-red-500/10 text-red-200" : "bg-emerald-500/10 text-emerald-200"}`}>{pesan.teks}</p>}
    </section>
  );
}
