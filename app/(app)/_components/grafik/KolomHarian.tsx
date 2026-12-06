"use client";

import { useState } from "react";
import { skalaRapi } from "@/lib/visual/hitung.ts";
import { WARNA } from "./warna.ts";

export type Kolom = { label: string; nilai: number | null; keterangan?: string };

const W = 330;
const H = 170;
// Kanan dilebarkan supaya label target ada di luar area batang (nggak ketimpa)
const PAD = { l: 34, r: 42, t: 12, b: 24 };
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

/**
 * Kolom per hari (satu seri) dengan garis target. Hari tanpa catatan digambar sebagai titik kosong.
 * Tap kolom buat lihat angkanya.
 */
export function KolomHarian({ kolom, target, satuan, warna, judul }: { kolom: Kolom[]; target: number; satuan: string; warna: string; judul: string }) {
  const [sel, setSel] = useState<number | null>(null);
  const maks = Math.max(target, ...kolom.map((k) => k.nilai ?? 0));
  const { atas, ticks } = skalaRapi(maks);
  const innerW = W - PAD.l - PAD.r;
  const innerH = H - PAD.t - PAD.b;
  const slot = innerW / kolom.length;
  const lebar = Math.min(24, slot * 0.6);
  const y = (v: number) => PAD.t + (1 - v / atas) * innerH;
  const dasar = y(0);
  const pilih = sel != null ? kolom[sel] : null;

  // Batang dengan ujung atas membulat 4px dan dasar persegi
  const batang = (x: number, top: number) => {
    const r = Math.min(4, (dasar - top) / 2, lebar / 2);
    return `M${x},${dasar} V${top + r} Q${x},${top} ${x + r},${top} H${x + lebar - r} Q${x + lebar},${top} ${x + lebar},${top + r} V${dasar} Z`;
  };

  return (
    <div>
      <p className="mb-1 min-h-5 text-sm">
        {pilih ? (
          <>
            <span className="text-slate-400">{pilih.label}: </span>
            <b className="font-semibold text-slate-100">{pilih.nilai == null ? "nothing logged" : `${fmt(pilih.nilai)} ${satuan}`}</b>
            {pilih.keterangan && <span className="text-slate-400"> · {pilih.keterangan}</span>}
          </>
        ) : (
          <span className="text-slate-500">Tap a day to see the number</span>
        )}
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full select-none" role="img" aria-label={`${judul}: ${kolom.map((k) => `${k.label} ${k.nilai == null ? "none" : fmt(k.nilai)}`).join(", ")}; target ${fmt(target)} ${satuan}`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? WARNA.sumbu : WARNA.grid} strokeWidth="1" />
            <text x={PAD.l - 6} y={y(t) + 3} textAnchor="end" fontSize="10" fill={WARNA.teksSekunder} className="tabular-nums">
              {t >= 1000 ? `${t / 1000}K` : t}
            </text>
          </g>
        ))}

        {kolom.map((k, i) => {
          const x = PAD.l + slot * i + (slot - lebar) / 2;
          const aktif = sel === i;
          return (
            <g key={i} onClick={() => setSel(aktif ? null : i)} className="cursor-pointer">
              <rect x={PAD.l + slot * i} y={PAD.t} width={slot} height={innerH + PAD.b} fill="transparent" />
              {k.nilai == null ? (
                <circle cx={x + lebar / 2} cy={dasar - 4} r="3" fill="none" stroke={WARNA.sumbu} strokeWidth="1.5" />
              ) : (
                k.nilai > 0 && <path d={batang(x, y(k.nilai))} fill={warna} opacity={sel == null || aktif ? 1 : 0.45} />
              )}
              <text x={x + lebar / 2} y={H - 8} textAnchor="middle" fontSize="10" fill={aktif ? "#e5e7eb" : WARNA.teksSekunder}>
                {k.label}
              </text>
            </g>
          );
        })}

        {/* Garis target */}
        <line x1={PAD.l} x2={W - PAD.r} y1={y(target)} y2={y(target)} stroke="#e5e7eb" strokeWidth="1" strokeOpacity="0.7" />
        <text x={W - PAD.r + 5} y={y(target) - 2} fontSize="10" fill="#e5e7eb">
          Target
        </text>
        <text x={W - PAD.r + 5} y={y(target) + 10} fontSize="10" fill="#e5e7eb" className="tabular-nums">
          {fmt(target)}
        </text>
      </svg>
    </div>
  );
}
