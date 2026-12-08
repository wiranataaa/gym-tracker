"use client";

import { useMemo, useState, useTransition } from "react";
import type { GerakanPilihan } from "@/lib/program/atur.ts";
import { ALAT_PILIHAN, langkahBawaan, OTOT_PILIHAN } from "@/lib/program/gerakanBaru.ts";
import { namaOtot } from "@/lib/label.ts";
import { buatGerakanApp } from "../actions.ts";
import { Stepper } from "./Stepper.tsx";

/**
 * Daftar semua gerakan (dikelompokkan per otot, bisa dicari) + bikin gerakan baru.
 * Dipakai di panel "Swap exercise" dan di Settings → Your program.
 */
export function PilihGerakan({ gerakan, onPilih, pending }: { gerakan: GerakanPilihan[]; onPilih: (id: number) => void; pending: boolean }) {
  const [cari, setCari] = useState("");
  const [baru, setBaru] = useState(false);

  const kelompok = useMemo(() => {
    const q = cari.trim().toLowerCase();
    const cocok = gerakan.filter((g) => !q || `${g.nama} ${g.otot} ${g.alat}`.toLowerCase().includes(q));
    const m = new Map<string, GerakanPilihan[]>();
    for (const g of cocok) m.set(g.otot, [...(m.get(g.otot) ?? []), g]);
    return [...m.entries()];
  }, [gerakan, cari]);

  if (baru) return <FormGerakanBaru namaAwal={cari} onBatal={() => setBaru(false)} onJadi={onPilih} />;

  return (
    <div className="space-y-2">
      <input
        value={cari}
        onChange={(e) => setCari(e.target.value)}
        placeholder="Search: bench, row, dumbbell…"
        className="w-full rounded-xl bg-black/30 px-3 py-2.5 text-sm text-slate-100 outline-none ring-1 ring-white/10 placeholder:text-slate-500 focus:ring-sky-400/60"
      />
      <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
        {kelompok.length === 0 && <p className="text-sm text-slate-400">Nothing matches. Add it as a new exercise below.</p>}
        {kelompok.map(([otot, list]) => (
          <div key={otot}>
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">{otot}</p>
            <div className="space-y-1.5">
              {list.map((g) => (
                <button key={g.id} disabled={pending} onClick={() => onPilih(g.id)} className="w-full rounded-xl bg-white/10 px-3 py-2.5 text-left active:bg-white/20 disabled:opacity-60">
                  <span className="block text-sm font-medium">{g.nama}</span>
                  <span className="block text-xs text-slate-400">{g.alat}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <button onClick={() => setBaru(true)} className="w-full rounded-xl border border-dashed border-white/20 px-3 py-2.5 text-sm text-slate-300 active:bg-white/10">
        ➕ Not in the list? Add a new exercise
      </button>
    </div>
  );
}

const pilihCls = (aktif: boolean) => `rounded-lg px-3 py-2 text-sm ${aktif ? "bg-sky-500 font-semibold text-sky-950" : "bg-white/10"}`;

function FormGerakanBaru({ namaAwal, onBatal, onJadi }: { namaAwal: string; onBatal: () => void; onJadi: (id: number) => void }) {
  const [nama, setNama] = useState(namaAwal);
  const [otot, setOtot] = useState<string>("Dada");
  const [jenis, setJenis] = useState<"compound" | "isolation">("compound");
  const [alat, setAlat] = useState<string>("Dumbbell + bench");
  const [langkahManual, setLangkahManual] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const langkah = langkahManual ?? langkahBawaan(alat, otot, jenis);

  function simpan() {
    setError(null);
    start(async () => {
      const r = await buatGerakanApp({ name: nama, muscleGroup: otot, kind: jenis, equipment: alat, incrementKg: langkah });
      if (r.ok) onJadi(r.id);
      else setError(r.error);
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">New exercise</p>
        <button onClick={onBatal} className="rounded-lg px-2 py-1 text-xs text-slate-400">
          ← Back to list
        </button>
      </div>
      <label className="block text-xs text-slate-400">
        Name
        <input
          value={nama}
          onChange={(e) => setNama(e.target.value)}
          maxLength={60}
          placeholder="e.g. Dumbbell Bench Press"
          className="mt-1 w-full rounded-xl bg-black/30 px-3 py-2.5 text-sm text-slate-100 outline-none ring-1 ring-white/10 focus:ring-sky-400/60"
        />
      </label>
      <div>
        <p className="mb-1 text-xs text-slate-400">Muscle group</p>
        <div className="flex flex-wrap gap-1.5">
          {OTOT_PILIHAN.map((o) => (
            <button key={o} onClick={() => setOtot(o)} className={pilihCls(otot === o)}>
              {namaOtot(o)}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-1 text-xs text-slate-400">Type</p>
        <div className="flex gap-1.5">
          <button onClick={() => setJenis("compound")} className={pilihCls(jenis === "compound")}>
            Compound (multi-joint)
          </button>
          <button onClick={() => setJenis("isolation")} className={pilihCls(jenis === "isolation")}>
            Isolation
          </button>
        </div>
      </div>
      <div>
        <p className="mb-1 text-xs text-slate-400">Equipment</p>
        <div className="flex flex-wrap gap-1.5">
          {ALAT_PILIHAN.map((a) => (
            <button key={a} onClick={() => setAlat(a)} className={pilihCls(alat === a)}>
              {a}
            </button>
          ))}
        </div>
      </div>
      {alat !== "Bodyweight" && (
        <Stepper label="Weight step when you progress" unit="kg" value={langkah} step={0.5} min={0.5} max={10} onChange={(n) => setLangkahManual(n)} />
      )}
      <p className="text-xs text-slate-500">
        {alat.startsWith("Dumbbell") ? "For dumbbells, log the weight of ONE dumbbell. " : ""}The first session has no target yet: pick a weight you can do for the reps, and the app takes it from there.
      </p>
      {error && <p className="text-sm text-red-300">{error}</p>}
      <button disabled={pending} onClick={simpan} className="w-full rounded-xl bg-sky-500 py-3 font-semibold text-sky-950 disabled:opacity-60">
        {pending ? "Saving…" : "Save and use it"}
      </button>
    </div>
  );
}
