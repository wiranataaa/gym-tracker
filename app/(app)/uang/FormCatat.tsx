"use client";

import { useState, useTransition } from "react";
import { catatUangApp } from "./actions.ts";

export function FormCatat() {
  const [teks, setTeks] = useState("");
  const [pending, start] = useTransition();
  const [info, setInfo] = useState<{ ok: boolean; teks: string } | null>(null);

  function kirim() {
    if (!teks.trim()) return;
    setInfo(null);
    start(async () => {
      const r = await catatUangApp(teks);
      if (r.ok) {
        setTeks("");
        setInfo({ ok: true, teks: `✅ ${r.pesan ?? "Saved"}` });
      } else setInfo({ ok: false, teks: r.error });
    });
  }

  return (
    <div className="space-y-2 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <p className="text-sm font-medium text-slate-300">Quick add</p>
      <div className="flex gap-2">
        <input
          value={teks}
          onChange={(e) => setTeks(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && kirim()}
          placeholder="warteg 25rb · +15jt gaji · tf 1jt bca ke ocbc"
          maxLength={200}
          enterKeyHint="send"
          className="min-w-0 flex-1 rounded-xl bg-black/30 px-3 py-3 text-sm text-slate-100 outline-none ring-1 ring-white/10 placeholder:text-slate-600 focus:ring-emerald-400/60"
        />
        <button disabled={pending || !teks.trim()} onClick={kirim} className="rounded-xl bg-emerald-500 px-4 py-3 font-semibold text-emerald-950 active:scale-[0.98] disabled:opacity-50">
          {pending ? "…" : "Add"}
        </button>
      </div>
      {info && <p className={`text-sm ${info.ok ? "text-emerald-300" : "text-red-300"}`}>{info.teks}</p>}
      <p className="text-xs text-slate-500">
        Same as the bot: amount (25rb, 1,5jt, 25.000), what it was, optional account (bca, ocbc, seabank, jenius, gopay later…). “kemarin” = yesterday. You can also send a receipt photo to the bot with the caption “struk”.
      </p>
    </div>
  );
}
