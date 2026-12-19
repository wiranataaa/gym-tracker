"use client";

import { useState, useTransition } from "react";
import { aturNudgeApp } from "./actions.ts";

export function NudgeJurnal({ nyala }: { nyala: boolean }) {
  const [aktif, setAktif] = useState(nyala);
  const [pending, start] = useTransition();
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-white/5 bg-white/[0.04] p-4 text-sm">
      <span>
        <span className="block font-medium">Evening nudge on Telegram</span>
        <span className="mt-0.5 block text-xs text-slate-400">Around 19:00 WIB, only if you haven’t written today.</span>
      </span>
      <input
        type="checkbox"
        checked={aktif}
        disabled={pending}
        onChange={(e) => {
          const v = e.target.checked;
          setAktif(v);
          start(async () => {
            const r = await aturNudgeApp(v);
            if (!r.ok) setAktif(!v);
          });
        }}
        className="h-6 w-6 shrink-0 accent-emerald-500"
      />
    </label>
  );
}
