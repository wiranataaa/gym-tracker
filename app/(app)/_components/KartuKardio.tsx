"use client";

import { useState, useTransition } from "react";
import { INCLINE_MAKS, SPEED_MAKS, SPEED_MIN, teksKardio, type DetailKardio } from "@/lib/program/kardioDetail.ts";
import { simpanKardio, simpanKardioIstirahat } from "../actions.ts";
import { Stepper } from "./Stepper.tsx";

type Props = {
  menitSaran: number;
  deskripsi: string;
  alasan: string;
  /** min yang sudah tercatat di sesi ini */
  tersimpan: number | null;
  /** incline/speed yang sudah tercatat di sesi ini */
  detail: DetailKardio | null;
  /** incline/speed sesi kardio terakhir, buat isian awal */
  terakhir: DetailKardio | null;
  /** hari istirahat: dicatat tanpa sesi angkat beban */
  istirahat?: boolean;
};

// Saran treadmill (8–10% incline, 5–5.5 km/jam): dipakai kalau belum pernah mencatat
const INCLINE_SARAN = 10;
const SPEED_SARAN = 5.5;

// Kardio: saran menit dari kode, dicatat setelah selesai (menit + incline + kecepatan treadmill).
export function KartuKardio({ menitSaran, deskripsi, alasan, tersimpan, detail, terakhir, istirahat = false }: Props) {
  const [min, setMenit] = useState(tersimpan ?? menitSaran);
  const [incline, setIncline] = useState(detail?.inclinePct ?? terakhir?.inclinePct ?? INCLINE_SARAN);
  const [speed, setSpeed] = useState(detail?.speedKmh ?? terakhir?.speedKmh ?? SPEED_SARAN);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function simpan(menit: number) {
    setError(null);
    setInfo(null);
    start(async () => {
      const r = await (istirahat ? simpanKardioIstirahat : simpanKardio)(menit, incline, speed);
      if (!r.ok) setError(r.error);
      else if (r.catatan) setInfo(r.catatan);
    });
  }

  return (
    <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="font-medium">🚶 {istirahat ? "Rest-day cardio" : "Cardio"}</p>
        {tersimpan ? (
          <span className="rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs text-emerald-200">✓ {teksKardio(tersimpan, detail)}</span>
        ) : (
          <span className="text-xs text-slate-400">suggested {menitSaran} min</span>
        )}
      </div>
      <p className="text-sm text-slate-300">{deskripsi}</p>
      {alasan && <p className="text-xs text-slate-500">{alasan}</p>}

      <Stepper label="Minutes" unit="min" value={min} step={5} min={0} max={240} onChange={(n) => setMenit(Math.round(n))} />
      <div className="grid grid-cols-2 gap-2">
        <Stepper label="Incline" unit="%" value={incline} step={0.5} min={0} max={INCLINE_MAKS} onChange={setIncline} />
        <Stepper label="Speed" unit="km/h" value={speed} step={0.5} min={SPEED_MIN} max={SPEED_MAKS} onChange={setSpeed} />
      </div>
      {!detail && terakhir && <p className="text-xs text-slate-500">Incline and speed are filled from your last cardio. Adjust if you changed them.</p>}

      {error && <p className="text-sm text-red-300">{error}</p>}
      {info && <p className="text-sm text-amber-200">{info}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button
          disabled={pending}
          onClick={() => simpan(min)}
          className="rounded-xl bg-emerald-500 py-3 font-semibold text-emerald-950 active:scale-[0.98] disabled:opacity-60"
        >
          {pending ? "Saving…" : tersimpan ? "Update" : "Save cardio"}
        </button>
        {tersimpan ? (
          <button disabled={pending} onClick={() => simpan(0)} className="rounded-xl bg-white/10 py-3 text-sm disabled:opacity-60">
            Remove log
          </button>
        ) : (
          <span className="flex items-center justify-center text-xs text-slate-500">{istirahat ? "Log it after your walk" : "After lifting"}</span>
        )}
      </div>
    </section>
  );
}
