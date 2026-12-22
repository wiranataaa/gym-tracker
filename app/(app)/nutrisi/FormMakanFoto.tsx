"use client";

import { useEffect, useRef, useState } from "react";
import { perkecilFoto } from "../_components/perkecilFoto.ts";
import { hitungMakanFoto } from "./actions.ts";

// Foto makanan dari app (sama seperti kirim foto ke bot): pilih foto, tulis catatan kalau perlu, lalu Send.
// Hasilnya muncul di daftar Meals sebagai draft, tinggal Save.
export function FormMakanFoto() {
  const kamera = useRef<HTMLInputElement>(null);
  const galeri = useRef<HTMLInputElement>(null);
  const [foto, setFoto] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [catatan, setCatatan] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState<{ jenis: "error" | "ok"; teks: string } | null>(null);

  useEffect(() => {
    if (!foto) return setPreviewUrl(null);
    const url = URL.createObjectURL(foto);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [foto]);

  function reset() {
    setFoto(null);
    if (kamera.current) kamera.current.value = "";
    if (galeri.current) galeri.current.value = "";
  }

  function pilih(file: File | undefined) {
    if (!file) return;
    setPesan(null);
    setFoto(file);
  }

  async function kirim() {
    if (!foto || sibuk) return;
    setPesan(null);
    setSibuk(true);
    try {
      const kecil = await perkecilFoto(foto, 1600, "makanan.jpg");
      const fd = new FormData();
      fd.set("foto", kecil);
      fd.set("catatan", catatan);
      const r = await hitungMakanFoto(fd);
      if (r.ok) {
        setCatatan("");
        reset();
        setPesan({ jenis: "ok", teks: "Done. Check it in the Meals list above, then tap Save." });
      } else {
        // Foto dan catatan dibiarkan supaya bisa langsung dikirim ulang atau diperbaiki
        setPesan({ jenis: "error", teks: r.error });
      }
    } catch {
      setPesan({ jenis: "error", teks: "Couldn’t process that photo. Try another one." });
    } finally {
      setSibuk(false);
    }
  }

  return (
    <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <p className="font-medium">Add a meal from a photo</p>

      <input ref={kamera} type="file" accept="image/*" capture="environment" onChange={(e) => pilih(e.target.files?.[0])} className="hidden" id="foto-makan-kamera" />
      <input ref={galeri} type="file" accept="image/*" onChange={(e) => pilih(e.target.files?.[0])} className="hidden" id="foto-makan-galeri" />

      {sibuk ? (
        <p className="animate-pulse py-4 text-center text-sm text-slate-300">Reading your meal, this takes a few seconds…</p>
      ) : foto ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {previewUrl && <img src={previewUrl} alt="Your meal" className="max-h-60 w-full rounded-xl object-cover" />}
          <textarea
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder="Tell me about it (optional). E.g. 2 scoops of rice, fried chicken thigh, tea with no sugar. Cooked with a lot of oil."
            className="w-full resize-none rounded-xl bg-white/10 px-3 py-2.5 text-base placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-400/50"
          />
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <button onClick={kirim} className="rounded-xl bg-emerald-500 px-4 py-3.5 font-semibold text-emerald-950 active:scale-[0.98]">
              Send
            </button>
            <button onClick={reset} className="rounded-xl bg-white/10 px-4 py-3.5 text-sm text-slate-300 active:bg-white/20">
              Remove photo
            </button>
          </div>
          <p className="text-xs text-slate-500">The photo is only read when you tap Send. Your note helps with portions and hidden things like oil or sugar.</p>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <label htmlFor="foto-makan-kamera" className="block cursor-pointer rounded-xl bg-emerald-500 px-4 py-3.5 text-center font-semibold text-emerald-950 active:scale-[0.98]">
              Take photo
            </label>
            <label htmlFor="foto-makan-galeri" className="block cursor-pointer rounded-xl bg-white/10 px-4 py-3.5 text-center font-medium active:bg-white/20">
              Choose photo
            </label>
          </div>
          <p className="text-xs text-slate-500">After you pick a photo you can add a few sentences, then tap Send.</p>
        </>
      )}

      {pesan && <p className={`rounded-xl px-3 py-2.5 text-sm ${pesan.jenis === "error" ? "bg-red-500/10 text-red-200" : "bg-emerald-500/10 text-emerald-200"}`}>{pesan.teks}</p>}
    </section>
  );
}
