"use client";

import { useState } from "react";
import { bacaAngka, jepit, nilaiSaatKetik, saringAngka } from "@/lib/angka.ts";

// Tombol +/− besar supaya gampang dipencet di gym. Angka juga bisa diketik: begitu disentuh
// kolomnya kosong (angka lama jadi bayangan), jadi tinggal ketik angka barunya.

type Props = {
  label: string;
  unit?: string;
  value: number;
  onChange: (n: number) => void;
  step: number;
  /** pilihan angka yang valid (mis. pelat mesin); +/- melompat antar angka ini */
  daftar?: number[] | null;
  min?: number;
  max?: number;
};

export function Stepper({ label, unit, value, onChange, step, daftar, min = 0, max = 500 }: Props) {
  /** teks yang sedang diketik; null = nggak lagi diedit */
  const [ketik, setKetik] = useState<string | null>(null);
  const geser = (n: number) => {
    setKetik(null);
    onChange(jepit(n, min, max));
  };

  function ubah(teks: string) {
    const bersih = saringAngka(teks);
    setKetik(bersih);
    // Diteruskan begitu masuk rentang; "7" menuju "74" nggak dipaksa jadi batas bawah
    const n = nilaiSaatKetik(bersih, min, max);
    if (n != null) onChange(n);
  }

  function selesai() {
    const n = ketik == null ? null : bacaAngka(ketik);
    setKetik(null);
    if (n != null) onChange(jepit(n, min, max));
  }

  const tampil = Number.isFinite(value) ? String(value) : "";
  const salah = !!ketik && nilaiSaatKetik(ketik, min, max) == null;

  return (
    <div className="flex flex-col items-center">
      <span className="mb-1.5 text-xs uppercase tracking-wide text-slate-400">{label}</span>
      <div className="flex w-full items-center gap-2">
        <button
          type="button"
          aria-label={`Decrease ${label}`}
          onClick={() => geser(daftar ? (daftar.filter((w) => w < value - 1e-9).pop() ?? value) : value - step)}
          className="h-14 w-14 shrink-0 rounded-2xl bg-white/10 text-3xl font-light active:scale-95 active:bg-white/20"
        >
          −
        </button>
        <div className="relative min-w-0 flex-1">
          <input
            type="text"
            inputMode="decimal"
            enterKeyHint="done"
            aria-label={label}
            value={ketik ?? tampil}
            placeholder={tampil}
            onFocus={() => setKetik("")}
            onChange={(e) => ubah(e.target.value)}
            onBlur={selesai}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            className={`h-14 w-full rounded-2xl bg-black/30 text-center text-2xl font-semibold outline-none ring-1 placeholder:text-slate-600 ${salah ? "ring-amber-400/70" : "ring-white/10 focus:ring-emerald-400/60"}`}
          />
          {unit && <span className="pointer-events-none absolute bottom-1 right-3 text-[10px] text-slate-500">{unit}</span>}
        </div>
        <button
          type="button"
          aria-label={`Increase ${label}`}
          onClick={() => geser(daftar ? (daftar.find((w) => w > value + 1e-9) ?? value) : value + step)}
          className="h-14 w-14 shrink-0 rounded-2xl bg-white/10 text-3xl font-light active:scale-95 active:bg-white/20"
        >
          +
        </button>
      </div>
    </div>
  );
}
