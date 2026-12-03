"use client";

import { useState, useTransition } from "react";
import { PESAN_WAKTU, type PilihanHari } from "@/lib/program/waktu.ts";
import { pilihWaktuGym } from "../actions.ts";

const PILIHAN: { nilai: PilihanHari; label: string }[] = [
  { nilai: "pagi", label: "☀️ Morning" },
  { nilai: "malam", label: "🌙 Tonight" },
  { nilai: "istirahat", label: "😴 Rest day" },
];

/** Rencana hari ini: gym pagi, malam, atau istirahat. Tap lagi pilihan yang aktif buat mengosongkan. */
export function PilihWaktu({ saatIni }: { saatIni: PilihanHari | null }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function pilih(w: PilihanHari) {
    setError(null);
    start(async () => {
      const r = await pilihWaktuGym(saatIni === w ? null : w);
      if (!r.ok) setError(r.error);
    });
  }

  return (
    <div className="space-y-2 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <p className="text-sm font-medium">🕒 {saatIni === "istirahat" ? "Changed your mind? Pick a time to train" : "When are you training today?"}</p>
      <div className="grid grid-cols-3 gap-2">
        {PILIHAN.map((p) => (
          <button
            key={p.nilai}
            disabled={pending}
            aria-pressed={saatIni === p.nilai}
            onClick={() => pilih(p.nilai)}
            className={`rounded-xl px-1 py-3 text-sm font-medium active:scale-[0.98] disabled:opacity-60 ${saatIni === p.nilai ? "bg-emerald-500 text-emerald-950" : "bg-white/10"}`}
          >
            {p.label}
          </button>
        ))}
      </div>
      {saatIni && <p className="text-xs text-slate-400">{PESAN_WAKTU[saatIni]}</p>}
      {error && <p className="text-sm text-red-300">{error}</p>}
    </div>
  );
}
