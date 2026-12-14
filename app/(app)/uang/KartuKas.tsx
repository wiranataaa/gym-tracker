"use client";

import { useState, useTransition } from "react";
import { fmtRp } from "@/lib/finance/uang.ts";
import { aturKasFloatApp, pindahUangApp } from "./actions.ts";

const input = "min-w-0 flex-1 rounded-xl bg-black/30 px-3 py-2.5 text-sm text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60";

export function KartuKas({ kasId, nama, saldo, stok, sumber }: { kasId: number; nama: string; saldo: number; stok: number | null; sumber: { id: number; nama: string }[] }) {
  const kurang = stok ? Math.max(0, stok - saldo) : 0;
  const [stokBaru, setStokBaru] = useState(stok ? String(stok) : "");
  const [dari, setDari] = useState<number | "">(sumber[0]?.id ?? "");
  const [isi, setIsi] = useState(kurang > 0 ? String(kurang) : "");
  const [pending, start] = useTransition();
  const [info, setInfo] = useState<{ ok: boolean; teks: string } | null>(null);
  const persen = stok ? Math.min(100, Math.round((saldo / stok) * 100)) : 0;

  return (
    <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <div className="flex items-baseline justify-between">
        <p className="font-medium">👛 Cash in hand</p>
        <p className="text-xl font-semibold">{fmtRp(saldo)}</p>
      </div>
      {stok ? (
        <>
          <div className="h-2.5 overflow-hidden rounded-full bg-white/10">
            <div className={`h-full rounded-full ${saldo <= 0 ? "bg-red-400" : persen < 25 ? "bg-amber-400" : "bg-emerald-400"}`} style={{ width: `${persen}%` }} />
          </div>
          <p className="text-xs text-slate-400">
            Monthly stock {fmtRp(stok)} · {kurang > 0 ? `top up ${fmtRp(kurang)} to be full` : "full ✅"}
          </p>
        </>
      ) : (
        <p className="text-xs text-slate-400">Set how much cash you like to carry each month (for parking, street food, and anything QRIS can’t pay).</p>
      )}

      <div className="flex gap-2">
        <input value={stokBaru} onChange={(e) => setStokBaru(e.target.value)} inputMode="decimal" placeholder="monthly cash stock, e.g. 300rb" className={input} />
        <button
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await aturKasFloatApp(stokBaru);
              setInfo(r.ok ? { ok: true, teks: "Saved" } : { ok: false, teks: r.error });
            })
          }
          className="rounded-xl bg-white/10 px-4 text-sm font-medium disabled:opacity-50"
        >
          Save
        </button>
      </div>

      <div className="space-y-2 border-t border-white/10 pt-3">
        <p className="text-xs text-slate-400">Withdraw cash to {nama} (moves money from an account, nothing is lost)</p>
        <div className="flex gap-2">
          <select value={dari} onChange={(e) => setDari(e.target.value ? Number(e.target.value) : "")} className={input}>
            {sumber.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nama}
              </option>
            ))}
          </select>
          <input value={isi} onChange={(e) => setIsi(e.target.value)} inputMode="decimal" placeholder="amount" className={input} />
        </div>
        <button
          disabled={pending || dari === "" || !isi.trim()}
          onClick={() =>
            start(async () => {
              const r = await pindahUangApp({ dari: Number(dari), ke: kasId, jumlah: isi, goalId: null });
              setInfo(r.ok ? { ok: true, teks: `✅ ${r.pesan ?? "Moved"}` } : { ok: false, teks: r.error });
              if (r.ok) setIsi("");
            })
          }
          className="w-full rounded-xl bg-emerald-500 py-3 font-semibold text-emerald-950 active:scale-[0.98] disabled:opacity-50"
        >
          {pending ? "…" : "Withdraw to cash"}
        </button>
      </div>
      {info && <p className={`text-sm ${info.ok ? "text-emerald-300" : "text-red-300"}`}>{info.teks}</p>}
    </section>
  );
}
