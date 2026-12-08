"use client";

import { useState, useTransition } from "react";
import type { GerakanPilihan } from "@/lib/program/atur.ts";
import type { Calon } from "@/lib/workout/ganti.ts";
import { calonGantiApp, gantiGerakanApp, semuaGerakanGantiApp } from "../actions.ts";
import { PilihGerakan } from "./PilihGerakan.tsx";

/**
 * Tombol "Ganti gerakan": saran pengganti (otot sama), atau pilih bebas dari semua gerakan / bikin baru.
 * Bawaannya buat sesi ini saja; centang "permanen" buat sekalian ubah program.
 */
export function PanelGanti({ exerciseId, nama, bolehPermanen, onGanti }: { exerciseId: number; nama: string; bolehPermanen: boolean; onGanti: (keId: number) => void }) {
  const [calon, setCalon] = useState<Calon[] | null>(null);
  const [semua, setSemua] = useState<GerakanPilihan[] | null>(null);
  const [permanen, setPermanen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function buka() {
    setError(null);
    start(async () => {
      const r = await calonGantiApp(exerciseId);
      if (r.ok) setCalon(r.calon);
      else setError(r.error);
    });
  }

  function bukaSemua() {
    setError(null);
    start(async () => {
      const r = await semuaGerakanGantiApp(exerciseId);
      if (r.ok) setSemua(r.gerakan);
      else setError(r.error);
    });
  }

  function tutup() {
    setCalon(null);
    setSemua(null);
    setPermanen(false);
  }

  function pilih(keId: number) {
    setError(null);
    start(async () => {
      const r = await gantiGerakanApp(exerciseId, keId, bolehPermanen && permanen);
      if (r.ok) {
        tutup();
        onGanti(keId);
      } else setError(r.error);
    });
  }

  return (
    <div className="space-y-2">
      {calon == null ? (
        <button disabled={pending} onClick={buka} className="w-full rounded-xl bg-white/5 px-4 py-3 text-sm text-slate-300 active:bg-white/15 disabled:opacity-60">
          {pending ? "Finding options…" : "🔁 Swap exercise"}
        </button>
      ) : (
        <div className="space-y-2 rounded-xl border border-sky-300/20 bg-sky-400/[0.06] p-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium">{semua ? "Pick any exercise" : "Swap to what?"}</p>
            <button onClick={tutup} className="rounded-lg px-2 py-1 text-xs text-slate-400">
              Cancel
            </button>
          </div>

          {bolehPermanen && (
            <label className="flex items-start gap-2.5 rounded-lg bg-black/20 px-3 py-2.5 text-sm">
              <input type="checkbox" checked={permanen} onChange={(e) => setPermanen(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-sky-500" />
              <span>
                Replace {nama} in my program for good
                <span className="block text-xs text-slate-400">{permanen ? "From now on this workout day uses the new exercise." : "Off: this session only, your program stays the same."}</span>
              </span>
            </label>
          )}

          {semua ? (
            <PilihGerakan gerakan={semua} onPilih={pilih} pending={pending} />
          ) : (
            <>
              {calon.length === 0 && <p className="text-sm text-slate-400">No suggested alternative. Pick any exercise below.</p>}
              {calon.map((c) => (
                <button key={c.id} disabled={pending} onClick={() => pilih(c.id)} className="w-full rounded-xl bg-white/10 px-3 py-2.5 text-left active:bg-white/20 disabled:opacity-60">
                  <span className="block text-sm font-medium">{c.name}</span>
                  <span className="block text-xs text-slate-400">
                    {c.alat} · {c.target}
                  </span>
                </button>
              ))}
              <button disabled={pending} onClick={bukaSemua} className="w-full rounded-xl border border-dashed border-white/20 px-3 py-2.5 text-sm text-slate-300 active:bg-white/10 disabled:opacity-60">
                {pending ? "Loading…" : "🔎 Pick any exercise (or add a new one)"}
              </button>
            </>
          )}
        </div>
      )}
      {error && <p className="text-sm text-red-300">{error}</p>}
    </div>
  );
}
