"use client";

import { useMemo, useState, useTransition } from "react";
import { fmtKg } from "@/lib/time.ts";
import type { ExerciseView, LoggedSet, TodayView } from "@/lib/workout/today.ts";
import { batalGantiApp, hapusSet, lewatiGerakan, selesaiLatihan, simpanSet } from "../actions.ts";
import { totalSet } from "@/lib/program/lewati.ts";
import { istirahatDetik } from "@/lib/workout/istirahat.ts";
import { KartuKardio } from "./KartuKardio.tsx";
import { PanelGanti } from "./PanelGanti.tsx";
import { Stepper } from "./Stepper.tsx";
import { SakelarTimer } from "./TimerIstirahat.tsx";
import { bacaSakelarMentah, bukaAudio, hentikanTimer, mulaiTimer, timerNyala } from "./timerStore.ts";

type Berjalan = Extract<TodayView, { kind: "berjalan" }>;
type Draft = { weight: number; reps: number };

const ENERGI = [
  { n: 1, emoji: "", label: "Drained" },
  { n: 2, emoji: "", label: "Tired" },
  { n: 3, emoji: "", label: "Okay" },
  { n: 4, emoji: "", label: "Good" },
  { n: 5, emoji: "", label: "Great" },
];

export function Pencatat({ view }: { view: Berjalan }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [rpe, setRpe] = useState<Record<number, number | null>>({});
  const [warmup, setWarmup] = useState<Record<number, boolean>>({});
  const [confirmDel, setConfirmDel] = useState<number | null>(null);
  const [showEnergy, setShowEnergy] = useState(false);

  const workingBy = useMemo(() => {
    const m = new Map<number, LoggedSet[]>();
    for (const s of view.logged) m.set(s.exerciseId, [...(m.get(s.exerciseId) ?? []), s]);
    return m;
  }, [view.logged]);

  const doneCount = (e: ExerciseView) => (workingBy.get(e.exerciseId) ?? []).filter((s) => !s.isWarmup).length;
  const beres = (e: ExerciseView) => view.skipped.includes(e.exerciseId) || doneCount(e) >= e.sets;
  const firstOpen = view.exercises.find((e) => !beres(e))?.exerciseId ?? view.exercises[0]?.exerciseId ?? null;
  const [openId, setOpenId] = useState<number | null>(firstOpen);

  // Set yang dilewati keluar dari hitungan rencana
  const { rencana: totalPlanned, beres: totalDone } = totalSet(
    view.exercises,
    new Map(view.exercises.map((e) => [e.exerciseId, doneCount(e)])),
    view.skipped,
  );

  function bukaBerikutnya(e: ExerciseView) {
    const idx = view.exercises.findIndex((x) => x.exerciseId === e.exerciseId);
    const next = view.exercises.slice(idx + 1).find((x) => !beres(x)) ?? view.exercises.slice(0, idx).find((x) => !beres(x));
    if (next) setOpenId(next.exerciseId);
  }

  function draftFor(e: ExerciseView): Draft {
    const d = drafts[e.exerciseId];
    if (d) return d;
    const list = (workingBy.get(e.exerciseId) ?? []).filter((s) => !s.isWarmup);
    const last = list[list.length - 1];
    return {
      // Gerakan berat badan sendiri mulai dari beban tambahan 0; lainnya dari target, atau 20 kg kalau belum ada riwayat
      weight: last?.weightKg ?? (e.bodyweight ? 0 : (e.targetWeightKg ?? 20)),
      reps: last?.reps ?? e.targetReps,
    };
  }

  function setDraft(e: ExerciseView, patch: Partial<Draft>) {
    setDrafts((prev) => ({ ...prev, [e.exerciseId]: { ...draftFor(e), ...patch } }));
  }

  function jalan(fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Failed");
      else after?.();
    });
  }

  function simpan(e: ExerciseView) {
    const d = draftFor(e);
    const isWarmup = !!warmup[e.exerciseId];
    const rpeSet = rpe[e.exerciseId] ?? null;
    bukaAudio(); // harus di dalam tap supaya bunyi timer bisa keluar nanti
    jalan(
      () => simpanSet({ exerciseId: e.exerciseId, weightKg: d.weight, reps: d.reps, rpe: rpeSet, isWarmup }),
      () => {
        // Timer istirahat: lama dari kode (jenis gerakan, RPE, mode singkat). Nggak perlu setelah set terakhir.
        const setTerakhir = !isWarmup && totalDone + 1 >= totalPlanned;
        if (timerNyala(bacaSakelarMentah()) && !setTerakhir) {
          mulaiTimer(istirahatDetik({ jenis: e.jenis, pemanasan: isWarmup, rpe: rpeSet, singkat: view.mode === "singkat" }));
        }
        // Simpan nilai terakhir sebagai default set berikutnya; pindah ke gerakan berikut kalau set penuh
        setDrafts((prev) => ({ ...prev, [e.exerciseId]: d }));
        setRpe((prev) => ({ ...prev, [e.exerciseId]: null }));
        if (!isWarmup && doneCount(e) + 1 >= e.sets) bukaBerikutnya(e);
      },
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between rounded-2xl bg-emerald-500/10 px-4 py-3">
        <div>
          <p className="font-semibold">{view.dayName}</p>
          <p className="text-xs text-emerald-200/70">{view.mode === "singkat" ? "Short version" : "Session in progress"}</p>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <p className="text-sm text-emerald-200">
            {totalDone}/{totalPlanned} set
          </p>
          <SakelarTimer />
        </div>
      </div>

      {error && <p className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</p>}

      {view.exercises.map((e) => {
        const logged = workingBy.get(e.exerciseId) ?? [];
        const n = doneCount(e);
        const open = openId === e.exerciseId;
        const d = draftFor(e);
        const penuh = n >= e.sets;
        const dilewati = !penuh && view.skipped.includes(e.exerciseId);

        return (
          <section
            key={e.exerciseId}
            className={`rounded-2xl border bg-white/[0.04] ${open ? "border-emerald-400/30" : "border-white/5"}`}
          >
            <button onClick={() => setOpenId(open ? null : e.exerciseId)} className="flex w-full items-start justify-between gap-3 p-4 text-left">
              <div className="min-w-0">
                <p className="font-medium leading-tight">{e.name}</p>
                {e.gantiDari && <p className="mt-0.5 text-xs text-sky-300">swapped from {e.gantiDari}</p>}
                <p className="mt-0.5 text-sm text-slate-300">
                  {e.sets} × {e.repMin}-{e.repMax}
                  {e.targetWeightKg != null && (
                    <span className="text-emerald-300">
                      {" "}
                      · target {fmtKg(e.targetWeightKg)} kg × {e.targetReps}
                    </span>
                  )}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-xs ${penuh ? "bg-emerald-500/20 text-emerald-200" : dilewati ? "bg-amber-500/20 text-amber-200" : "bg-white/10 text-slate-300"}`}
              >
                {penuh ? "✓ " : dilewati ? "Skipped " : ""}
                {Math.min(n, e.sets)}/{e.sets}
              </span>
            </button>

            {logged.length > 0 && (
              <div className="flex flex-wrap gap-2 px-4 pb-3">
                {logged.map((s) =>
                  confirmDel === s.id ? (
                    <span key={s.id} className="flex items-center gap-1 rounded-full bg-red-500/15 py-1 pl-3 pr-1 text-sm">
                      Delete?
                      <button
                        disabled={pending}
                        onClick={() => jalan(() => hapusSet(s.id), () => setConfirmDel(null))}
                        className="rounded-full bg-red-500 px-3 py-1 text-xs font-semibold text-white"
                      >
                        Yes
                      </button>
                      <button onClick={() => setConfirmDel(null)} className="rounded-full bg-white/10 px-3 py-1 text-xs">
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      key={s.id}
                      onClick={() => setConfirmDel(s.id)}
                      className={`rounded-full px-3 py-1 text-sm ${s.isWarmup ? "bg-white/5 text-slate-400" : "bg-white/10"}`}
                      title="Tap to delete"
                    >
                      {s.isWarmup ? "W · " : ""}
                      {fmtKg(s.weightKg)} × {s.reps}
                      {s.rpe ? ` · RPE ${s.rpe}` : ""}
                    </button>
                  ),
                )}
              </div>
            )}

            {open && (
              <div className="space-y-4 border-t border-white/5 p-4">
                <p className="text-xs text-slate-500">{e.note}</p>
                <Stepper
                  label={e.bodyweight ? "Added weight (0 = bodyweight)" : "Weight"}
                  unit="kg"
                  value={d.weight}
                  step={e.stepKg}
                  daftar={e.daftarKg}
                  max={500}
                  onChange={(w) => setDraft(e, { weight: w })}
                />
                <Stepper label="Reps" value={d.reps} step={1} min={1} max={100} onChange={(r) => setDraft(e, { reps: Math.round(r) })} />

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-400">RPE</span>
                  {[6, 7, 8, 9, 10].map((v) => (
                    <button
                      key={v}
                      onClick={() => setRpe((p) => ({ ...p, [e.exerciseId]: p[e.exerciseId] === v ? null : v }))}
                      className={`h-9 w-9 rounded-full text-sm ${rpe[e.exerciseId] === v ? "bg-emerald-500 font-semibold text-emerald-950" : "bg-white/10"}`}
                    >
                      {v}
                    </button>
                  ))}
                  <details className="basis-full text-xs text-slate-400">
                    <summary className="cursor-pointer text-slate-300">What is RPE? (optional)</summary>
                    <p className="mt-1.5 leading-relaxed">
                      RPE = how hard the set felt, on a 1-10 scale. <b>10</b> = all out, not one more rep. <b>9</b> = 1 rep left. <b>8</b> = 2 reps left. <b>7</b> = 3 reps left. <b>6</b> = very easy. The weight only goes up automatically when every set hits the top of the rep range at RPE 8 or lower.
                    </p>
                  </details>
                  <label className="ml-auto flex items-center gap-2 text-sm text-slate-300">
                    <input
                      type="checkbox"
                      checked={!!warmup[e.exerciseId]}
                      onChange={(ev) => setWarmup((p) => ({ ...p, [e.exerciseId]: ev.target.checked }))}
                      className="h-4 w-4 accent-emerald-500"
                    />
                    Warm-up
                  </label>
                </div>

                <button
                  disabled={pending}
                  onClick={() => simpan(e)}
                  className="w-full rounded-2xl bg-emerald-500 px-5 py-4 text-lg font-semibold text-emerald-950 active:scale-[0.98] disabled:opacity-60"
                >
                  {pending ? "Saving…" : `Save ${warmup[e.exerciseId] ? "warm-up set" : `set ${n + 1}`}`}
                </button>

                {!penuh && !dilewati && <PanelGanti key={`ganti-${e.exerciseId}`} exerciseId={e.exerciseId} nama={e.name} bolehPermanen={n === 0} onGanti={(keId) => setOpenId(keId)} />}

                {e.gantiDari && n === 0 && (
                  <button
                    disabled={pending}
                    onClick={() => jalan(() => batalGantiApp(e.exerciseId))}
                    className="w-full rounded-xl bg-white/5 px-4 py-3 text-sm text-slate-300 active:bg-white/15 disabled:opacity-60"
                  >
                    Revert to {e.gantiDari}
                  </button>
                )}

                {!penuh &&
                  (dilewati ? (
                    <button
                      disabled={pending}
                      onClick={() => jalan(() => lewatiGerakan(e.exerciseId, false))}
                      className="w-full rounded-xl bg-amber-500/15 px-4 py-3 text-sm text-amber-100 disabled:opacity-60"
                    >
                      Remaining sets skipped. Tap to undo
                    </button>
                  ) : (
                    <button
                      disabled={pending}
                      onClick={() => jalan(() => lewatiGerakan(e.exerciseId, true), () => bukaBerikutnya(e))}
                      className="w-full rounded-xl bg-white/5 px-4 py-3 text-sm text-slate-300 active:bg-white/15 disabled:opacity-60"
                    >
                      {n === 0 ? "Skip this exercise" : `Gassed? Skip the last ${e.sets - n} set(s)`}
                    </button>
                  ))}
              </div>
            )}
          </section>
        );
      })}

      <KartuKardio menitSaran={view.kardio.menit} deskripsi={view.kardio.deskripsi} alasan={view.kardio.alasan} tersimpan={view.cardioMin} detail={view.cardioDetail} terakhir={view.cardioTerakhir} />

      {!showEnergy ? (
        <button onClick={() => setShowEnergy(true)} className="w-full rounded-2xl bg-white/10 px-5 py-4 text-base font-medium active:bg-white/20">
          Finish workout
        </button>
      ) : (
        <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4">
          <p className="mb-3 text-center font-medium">How was your energy?</p>
          <div className="grid grid-cols-5 gap-2">
            {ENERGI.map((x) => (
              <button
                key={x.n}
                disabled={pending}
                onClick={() => jalan(() => selesaiLatihan(x.n), hentikanTimer)}
                className="flex flex-col items-center gap-1 rounded-xl bg-white/10 py-3 active:bg-emerald-500/30 disabled:opacity-60"
              >
                <span className="text-xl font-semibold">{x.n}</span>
                <span className="text-[11px] text-slate-300">{x.label}</span>
              </button>
            ))}
          </div>
          <button onClick={() => setShowEnergy(false)} className="mt-3 w-full text-sm text-slate-400">
            Not yet, keep training
          </button>
        </div>
      )}
    </div>
  );
}
