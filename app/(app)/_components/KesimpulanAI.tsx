"use client";

import { useState, useTransition } from "react";
import { fmtInt, fmtKg } from "@/lib/time.ts";
import type { KesimpulanView } from "@/lib/workout/kesimpulan.ts";
import { buatKesimpulanApp } from "../actions.ts";
import { VisualKesimpulan } from "./VisualKesimpulan.tsx";

/**
 * Kesimpulan AI satu hari latihan. Dibuat hanya kalau tombolnya ditekan (setelah makan malam, whey, dan
 * creatine dicatat), dan bisa diperbarui. Dipakai di halaman Today dan detail History.
 */
export function KesimpulanAI({ data }: { data: KesimpulanView }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [tampil, setTampil] = useState<"visual" | "teks">("visual");
  const { teks, basi, tercatat, bisa, visual } = data;

  if (!teks && !bisa) return null;

  function buat() {
    setError(null);
    start(async () => {
      try {
        const r = await buatKesimpulanApp(data.sessionId);
        if (!r.ok) setError(r.error);
      } catch {
        setError("That took too long or the connection dropped. Try again.");
      }
    });
  }

  const tombol = "w-full rounded-2xl py-3.5 font-semibold active:scale-[0.98] disabled:opacity-60";

  return (
    <section className="space-y-3 rounded-2xl border border-emerald-400/20 bg-emerald-500/[0.06] p-4">
      {teks ? (
        <>
          {visual && (
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/20 p-1 text-sm">
              {(["visual", "teks"] as const).map((k) => (
                <button key={k} onClick={() => setTampil(k)} aria-pressed={tampil === k} className={`rounded-lg py-2 ${tampil === k ? "bg-white/15 font-medium" : "text-slate-400"}`}>
                  {k === "visual" ? "📊 Charts" : "📝 Full text"}
                </button>
              ))}
            </div>
          )}
          {visual && tampil === "visual" ? (
            <>
              <p className="font-medium">{teks.split("\n")[0]}</p>
              <VisualKesimpulan data={visual} />
              <button onClick={() => setTampil("teks")} className="w-full rounded-xl bg-white/5 py-2.5 text-sm text-slate-300">
                📝 Read what to keep and improve
              </button>
            </>
          ) : (
            <p className="whitespace-pre-wrap text-sm leading-relaxed">{teks}</p>
          )}
        </>
      ) : (
        <div>
          <p className="font-medium">🧠 AI summary</p>
          <p className="mt-1 text-sm text-slate-300">Log dinner, whey, and creatine first, then tap the button. It uses everything logged for this day.</p>
        </div>
      )}

      {(!teks || basi) && (
        <div className="rounded-xl bg-black/20 px-3 py-2.5 text-xs leading-relaxed text-slate-300">
          <p>
            🍽️ Logged: {fmtInt(tercatat.kcal)} / {fmtInt(data.targetKcal)} kcal · protein {fmtKg(tercatat.proteinG)} / {data.targetProteinG} g · {tercatat.makan} {tercatat.makan === 1 ? "entry" : "entries"}
          </p>
          {tercatat.suplemen?.map((s) => (
            <p key={s.nama}>
              {s.diminum > 0 ? "✅" : "⬜"} {s.nama}
              {s.diminum > 1 ? ` (${s.diminum}x)` : s.diminum === 0 ? " — not logged" : ""}
            </p>
          ))}
        </div>
      )}

      {teks && basi && <p className="rounded-xl bg-amber-500/10 px-3 py-2.5 text-sm text-amber-100">⚠️ {basi}</p>}
      {error && <p className="rounded-xl bg-red-500/10 px-3 py-2.5 text-sm text-red-200">{error}</p>}

      {bisa && (
        <button disabled={pending} onClick={buat} className={`${tombol} ${teks && !basi ? "bg-white/10 text-sm" : "bg-emerald-500 text-emerald-950"}`}>
          {pending ? "🧠 Writing your summary…" : teks ? "🔄 Update summary" : "🧠 Get AI summary"}
        </button>
      )}
    </section>
  );
}
