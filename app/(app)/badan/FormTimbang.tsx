"use client";

import { useState, useTransition } from "react";
import type { Kondisi } from "@/lib/body/db.ts";
import { Stepper } from "../_components/Stepper.tsx";
import { simpanTimbangan } from "./actions.ts";

export const PILIHAN: { nilai: Kondisi; judul: string; ket: string }[] = [
  { nilai: "sebelum_latihan", judul: "Before training (at the gym)", ket: "Best: weigh at the gym on your last training day of the week, before you start. Same conditions every week." },
  { nilai: "pagi_puasa", judul: "Morning, fasted", ket: "After waking up and using the toilet." },
  { nilai: "setelah_olahraga", judul: "After training", ket: "Weight can dip temporarily from sweating." },
  { nilai: "lainnya", judul: "Other", ket: "Still logged, but not counted as standard." },
];

export function FormTimbang({ awal }: { awal: number }) {
  const [berat, setBerat] = useState(awal);
  const [kondisi, setKondisi] = useState<Kondisi>("sebelum_latihan");
  const [error, setError] = useState<string | null>(null);
  const [tersimpan, setTersimpan] = useState(false);
  const [pending, start] = useTransition();

  function simpan() {
    setError(null);
    setTersimpan(false);
    start(async () => {
      const r = await simpanTimbangan({ weightKg: berat, kondisi });
      if (r.ok) setTersimpan(true);
      else setError(r.error);
    });
  }

  return (
    <div className="space-y-4 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <p className="font-medium">⚖️ Log body weight</p>
      <Stepper
        label="Weight"
        unit="kg"
        value={berat}
        step={0.1}
        min={30}
        max={250}
        onChange={(n) => {
          setTersimpan(false);
          setBerat(Math.round(n * 10) / 10);
        }}
      />

      <fieldset className="space-y-2">
        <legend className="mb-1 text-xs text-slate-400">Weigh-in condition</legend>
        {PILIHAN.map((p) => (
          <label key={p.nilai} className={`flex cursor-pointer items-start gap-3 rounded-xl p-3 text-sm ${kondisi === p.nilai ? "bg-emerald-500/15 ring-1 ring-emerald-400/40" : "bg-white/5"}`}>
            <input type="radio" name="kondisi" checked={kondisi === p.nilai} onChange={() => setKondisi(p.nilai)} className="mt-0.5 h-5 w-5 accent-emerald-500" />
            <span>
              <span className="font-medium">{p.judul}</span>
              <span className="block text-xs text-slate-400">{p.ket}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {error && <p className="text-sm text-red-300">{error}</p>}
      {tersimpan && <p className="text-sm text-emerald-300">✅ Saved</p>}

      <button
        disabled={pending}
        onClick={simpan}
        className="w-full rounded-2xl bg-emerald-500 px-5 py-4 text-lg font-semibold text-emerald-950 active:scale-[0.98] disabled:opacity-60"
      >
        {pending ? "Saving…" : "Save weigh-in"}
      </button>
    </div>
  );
}
