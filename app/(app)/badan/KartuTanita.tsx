"use client";

import { useRef, useState, useTransition } from "react";
import type { Kondisi } from "@/lib/body/db.ts";
import { validasiKomposisi, type KomposisiBaca } from "@/lib/body/tanitaValid.ts";
import { InputAngka } from "../_components/InputAngka.tsx";
import { perkecilFoto } from "../_components/perkecilFoto.ts";
import { PILIHAN } from "./FormTimbang.tsx";
import { bacaTanitaApp, simpanTanitaApp } from "./tanitaActions.ts";

const KOLOM: { kunci: keyof KomposisiBaca; label: string; satuan: string }[] = [
  { kunci: "beratKg", label: "Weight", satuan: "kg" },
  { kunci: "bodyFatPct", label: "Body fat", satuan: "%" },
  { kunci: "muscleMassKg", label: "Muscle mass", satuan: "kg" },
  { kunci: "muscleScore", label: "Muscle score", satuan: "" },
  { kunci: "bmi", label: "BMI", satuan: "" },
  { kunci: "muscleQuality", label: "Muscle quality", satuan: "" },
  { kunci: "visceralFat", label: "Visceral fat", satuan: "" },
  { kunci: "boneMassKg", label: "Bone mass", satuan: "kg" },
  { kunci: "bodyWaterPct", label: "Body water", satuan: "%" },
  { kunci: "bmrKcal", label: "BMR", satuan: "kcal" },
  { kunci: "metabolicAge", label: "Metabolic age", satuan: "" },
];

const isian = "mt-1 w-full rounded-xl bg-black/30 px-3 py-2.5 text-base text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60";

type Tahap = "diam" | "membaca" | "periksa";

export function KartuTanita({ hariIni }: { hariIni: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [tahap, setTahap] = useState<Tahap>("diam");
  const [data, setData] = useState<KomposisiBaca | null>(null);
  const [tinggi, setTinggi] = useState(0);
  const [dihitung, setDihitung] = useState<string[]>([]);
  const [catatan, setCatatan] = useState("");
  const [kondisi, setKondisi] = useState<Kondisi>("sebelum_latihan");
  const [pesan, setPesan] = useState<{ jenis: "error" | "ok"; teks: string } | null>(null);
  const [pending, start] = useTransition();

  // Diperiksa ulang tiap angka dikoreksi, jadi peringatannya hilang begitu angkanya benar
  const { masalah, peringatan } = data ? validasiKomposisi(data, tinggi) : { masalah: [], peringatan: [] };

  async function pilihFoto(file: File | undefined) {
    if (!file) return;
    setPesan(null);
    setTahap("membaca");
    try {
      const kecil = await perkecilFoto(file, 1600, "tanita.jpg");
      const fd = new FormData();
      fd.set("foto", kecil);
      const r = await bacaTanitaApp(fd);
      if (!r.ok) {
        setPesan({ jenis: "error", teks: r.error });
        setTahap("diam");
        return;
      }
      setData(r.data);
      setTinggi(r.tinggiCm);
      setDihitung(r.dihitung);
      setCatatan(r.catatan);
      setTahap("periksa");
    } catch {
      setPesan({ jenis: "error", teks: "Couldn’t process that photo. Try another one." });
      setTahap("diam");
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  function ubah(k: keyof KomposisiBaca, n: number | null) {
    setData((d) => (d ? { ...d, [k]: n } : d));
  }

  function simpan() {
    if (!data) return;
    setPesan(null);
    start(async () => {
      const r = await simpanTanitaApp({ data, kondisi });
      if (!r.ok) {
        setPesan({ jenis: "error", teks: r.error });
        return;
      }
      setPesan({ jenis: "ok", teks: r.pesan });
      setTahap("diam");
      setData(null);
    });
  }

  return (
    <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <p className="font-medium">Read from a Tanita screenshot</p>

      {tahap === "diam" && (
        <>
          <p className="text-xs text-slate-400">Pick a screenshot or photo of the &quot;Body Comp&quot; page in the Tanita app. All numbers are read automatically (including the row-shift fix) and you check them before saving.</p>
          <input ref={input} type="file" accept="image/*" onChange={(e) => pilihFoto(e.target.files?.[0])} className="hidden" id="foto-tanita" />
          <label htmlFor="foto-tanita" className="block cursor-pointer rounded-xl bg-white/10 px-4 py-3.5 text-center font-medium active:bg-white/20">
            Choose photo
          </label>
        </>
      )}

      {tahap === "membaca" && <p className="animate-pulse py-4 text-center text-sm text-slate-300">Reading the Tanita screen…</p>}

      {tahap === "periksa" && data && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-xs text-slate-400">
              Date
              <input type="date" value={data.tanggal ?? hariIni} max={hariIni} onChange={(e) => setData((d) => (d ? { ...d, tanggal: e.target.value || null } : d))} className={isian} />
            </label>
            <label className="block text-xs text-slate-400">
              Time
              <input type="time" value={data.jam ?? ""} onChange={(e) => setData((d) => (d ? { ...d, jam: e.target.value || null } : d))} className={isian} />
            </label>
          </div>
          {masalah.length > 0 && (
            <div className="rounded-xl bg-red-500/10 p-3 text-sm text-red-200">
              <p className="mb-1 font-medium">Some numbers look suspicious, fix them first:</p>
              <ul className="list-disc space-y-0.5 pl-5">
                {masalah.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          )}
          {peringatan.length > 0 && <p className="rounded-xl bg-amber-400/10 p-3 text-xs text-amber-100">{peringatan.join(" ")}</p>}
          {dihitung.length > 0 && <p className="rounded-xl bg-sky-400/10 p-3 text-xs text-sky-200">Couldn’t read {dihitung.join(" and ")}, so it’s worked out from the other numbers. Compare it with your screenshot.</p>}
          {catatan && <p className="text-xs text-slate-500">Reader note: {catatan}</p>}

          <div className="grid grid-cols-2 gap-2">
            {KOLOM.map((k) => (
              <label key={k.kunci} className="block text-xs text-slate-400">
                {k.label} {k.satuan && `(${k.satuan})`}
                <InputAngka
                  value={data[k.kunci] as number | null}
                  onChange={(n) => ubah(k.kunci, n)}
                  className={isian}
                />
              </label>
            ))}
          </div>

          <fieldset className="space-y-2">
            <legend className="mb-1 text-xs text-slate-400">Weigh-in condition</legend>
            {PILIHAN.map((p) => (
              <label key={p.nilai} className={`flex cursor-pointer items-center gap-3 rounded-xl p-3 text-sm ${kondisi === p.nilai ? "bg-emerald-500/15 ring-1 ring-emerald-400/40" : "bg-white/5"}`}>
                <input type="radio" name="kondisi-tanita" checked={kondisi === p.nilai} onChange={() => setKondisi(p.nilai)} className="h-5 w-5 accent-emerald-500" />
                {p.judul}
              </label>
            ))}
          </fieldset>

          <div className="grid grid-cols-2 gap-2">
            <button disabled={pending} onClick={simpan} className="rounded-xl bg-emerald-500 py-3.5 font-semibold text-emerald-950 active:scale-[0.98] disabled:opacity-60">
              {pending ? "Saving…" : "Save"}
            </button>
            <button
              onClick={() => {
                setTahap("diam");
                setData(null);
              }}
              className="rounded-xl bg-white/10 py-3.5"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {pesan && <p className={`rounded-xl px-3 py-2.5 text-sm ${pesan.jenis === "error" ? "bg-red-500/10 text-red-200" : "bg-emerald-500/10 text-emerald-200"}`}>{pesan.teks}</p>}
    </section>
  );
}
