"use client";

import { useState, useTransition } from "react";
import { buatRingkasanUangApp } from "./actions.ts";

export type RingkasanTab = {
  id: string;
  label: string;
  kind: "week" | "month";
  period: string;
  saved: { teks: string; dibuat: string; aiWritten: boolean } | null;
};

const waktu = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function RingkasanKartu({ tabs }: { tabs: RingkasanTab[] }) {
  const [aktif, setAktif] = useState(tabs[0].id);
  const [simpanan, setSimpanan] = useState<Record<string, RingkasanTab["saved"]>>(() => Object.fromEntries(tabs.map((t) => [t.id, t.saved])));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const tab = tabs.find((t) => t.id === aktif)!;
  const isi = simpanan[aktif];

  const tulis = () => {
    setError(null);
    start(async () => {
      const r = await buatRingkasanUangApp(tab.kind, tab.period);
      if (!r.ok) setError(r.error);
      else setSimpanan((s) => ({ ...s, [aktif]: { teks: r.teks, dibuat: r.dibuat, aiWritten: r.pakaiAi } }));
    });
  };

  return (
    <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <p className="font-medium">🧠 AI summary</p>
      <div className="flex gap-2">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => { setAktif(t.id); setError(null); }} className={`rounded-full px-3.5 py-1.5 text-sm ${t.id === aktif ? "bg-emerald-500 font-semibold text-emerald-950" : "bg-white/10 text-slate-200"}`}>
            {t.label}
          </button>
        ))}
      </div>

      {isi ? (
        <>
          <p className="whitespace-pre-line text-sm leading-relaxed text-slate-200">{isi.teks}</p>
          <p className="text-xs text-slate-500">
            Written {waktu(isi.dibuat)}
            {!isi.aiWritten && " · plain version (the AI was busy)"}. The numbers are calculated by the app; the AI only explains them.
          </p>
        </>
      ) : (
        <p className="text-sm text-slate-400">Nothing written for this period yet. Tap the button and I’ll go through the numbers.</p>
      )}

      {error && <p className="rounded-xl bg-red-500/10 px-3 py-2.5 text-sm text-red-200">{error}</p>}
      <button disabled={pending} onClick={tulis} className="w-full rounded-xl bg-white/10 py-3 font-medium active:bg-white/20 disabled:opacity-60">
        {pending ? "Writing…" : isi ? "↻ Refresh summary" : "Write summary"}
      </button>
    </section>
  );
}
