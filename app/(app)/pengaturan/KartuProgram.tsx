"use client";

import { useState, useTransition } from "react";
import type { GerakanPilihan, HariProgram } from "@/lib/program/atur.ts";
import { PilihGerakan } from "../_components/PilihGerakan.tsx";
import { gantiProgramApp } from "./actions.ts";

/** Program latihan: lihat isi tiap hari dan ganti gerakannya sendiri (berlaku seterusnya). */
export function KartuProgram({ hari, gerakan }: { hari: HariProgram[]; gerakan: GerakanPilihan[] }) {
  const [buka, setBuka] = useState<number | null>(hari[0]?.id ?? null);
  const [ubah, setUbah] = useState<number | null>(null);
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null);
  const [pending, start] = useTransition();

  function pilih(pdeId: number, keId: number) {
    setPesan(null);
    start(async () => {
      const r = await gantiProgramApp(pdeId, keId);
      if (r.ok) {
        setUbah(null);
        setPesan({ ok: true, teks: `✓ ${r.dari} → ${r.ke}. Your next workouts use it.` });
      } else setPesan({ ok: false, teks: r.error });
    });
  }

  return (
    <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <div>
        <p className="font-medium">🏋️ Your program</p>
        <p className="text-xs text-slate-400">Swap any exercise for good, from the list or one you add yourself. Sets and reps stay the same; weight targets come from that exercise’s own logs.</p>
      </div>

      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {hari.map((h) => (
          <button
            key={h.id}
            onClick={() => {
              setBuka(h.id);
              setUbah(null);
            }}
            className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${buka === h.id ? "bg-emerald-500 font-semibold text-emerald-950" : "bg-white/10"}`}
          >
            {h.bonus ? "✨ " : ""}
            {h.nama.replace(/ — .*/, "")}
          </button>
        ))}
      </div>

      {pesan && <p className={`text-sm ${pesan.ok ? "text-emerald-300" : "text-red-300"}`}>{pesan.teks}</p>}

      {hari
        .filter((h) => h.id === buka)
        .map((h) => (
          <div key={h.id} className="space-y-2">
            <p className="text-sm text-slate-300">{h.nama}</p>
            {h.items.map((it, i) => (
              <div key={it.pdeId} className="rounded-xl bg-white/5 p-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      {i + 1}. {it.nama}
                    </p>
                    <p className="text-xs text-slate-400">
                      {it.alat} · {it.sets} × {it.repMin}-{it.repMax}
                    </p>
                  </div>
                  <button onClick={() => setUbah(ubah === it.pdeId ? null : it.pdeId)} className="shrink-0 rounded-lg bg-white/10 px-3 py-2 text-sm">
                    {ubah === it.pdeId ? "Close" : "Change"}
                  </button>
                </div>
                {ubah === it.pdeId && (
                  <div className="mt-3 border-t border-white/5 pt-3">
                    <PilihGerakan gerakan={gerakan.filter((g) => !h.items.some((x) => x.exerciseId === g.id))} onPilih={(id) => pilih(it.pdeId, id)} pending={pending} />
                  </div>
                )}
              </div>
            ))}
          </div>
        ))}
    </section>
  );
}
