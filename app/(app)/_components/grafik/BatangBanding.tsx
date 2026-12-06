"use client";

import { useState } from "react";
import { WARNA } from "./warna.ts";

export type BarisBanding = { label: string; sekarang: number; lalu: number | null };

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

/**
 * Batang mendatar berpasangan: sesi ini (biru) vs sesi lalu (oranye) per kelompok otot.
 * Legenda selalu ada; angka sesi ini di ujung batang; tap baris buat lihat dua-duanya.
 */
export function BatangBanding({ baris, satuan }: { baris: BarisBanding[]; satuan: string }) {
  const [sel, setSel] = useState<number | null>(null);
  const maks = Math.max(1, ...baris.flatMap((b) => [b.sekarang, b.lalu ?? 0]));
  const lebar = (v: number) => `${(v / maks) * 100}%`;

  return (
    <div>
      <div className="mb-2 flex gap-4 text-xs text-slate-300">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: WARNA.sekarang }} /> This session
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: WARNA.lalu }} /> Last time
        </span>
      </div>
      <div className="space-y-2.5">
        {baris.map((b, i) => (
          <button key={b.label} onClick={() => setSel(sel === i ? null : i)} className="block w-full text-left">
            <div className="flex items-baseline justify-between text-xs">
              <span className="text-slate-300">{b.label}</span>
              <span className="tabular-nums text-slate-400">
                {sel === i ? `${fmt(b.sekarang)} vs ${b.lalu == null ? "—" : fmt(b.lalu)} ${satuan}` : `${fmt(b.sekarang)} ${satuan}`}
              </span>
            </div>
            <div className="mt-1 space-y-0.5">
              <div className="h-2.5 rounded-r" style={{ width: b.sekarang > 0 ? lebar(b.sekarang) : "2px", backgroundColor: WARNA.sekarang }} />
              {b.lalu != null && <div className="h-2.5 rounded-r" style={{ width: b.lalu > 0 ? lebar(b.lalu) : "2px", backgroundColor: WARNA.lalu }} />}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
