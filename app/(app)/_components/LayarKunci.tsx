"use client";

import { startAuthentication } from "@simplewebauthn/browser";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { keluar } from "../actions.ts";
import { opsiBukaKunci, verifikasiBukaKunci } from "../kunci-actions.ts";
import { Ikon } from "./Ikon.tsx";

export function LayarKunci() {
  const router = useRouter();
  const [pesan, setPesan] = useState<string | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const sudahCoba = useRef(false);

  async function buka() {
    if (sibuk) return;
    setSibuk(true);
    setPesan(null);
    try {
      const o = await opsiBukaKunci();
      if (!o.ok) return setPesan(o.error);
      const respons = await startAuthentication({ optionsJSON: o.opsi });
      const v = await verifikasiBukaKunci(respons);
      if (!v.ok) return setPesan(v.error);
      router.refresh();
    } catch (e) {
      const nama = (e as { name?: string }).name;
      setPesan(nama === "NotAllowedError" ? "Cancelled. Tap the button to try again." : "Couldn’t unlock. Tap the button to try again.");
    } finally {
      setSibuk(false);
    }
  }

  // Munculkan Face ID / sidik jari sekali otomatis; kalau browser menolak tanpa sentuhan, tombol tetap ada
  useEffect(() => {
    if (sudahCoba.current) return;
    sudahCoba.current = true;
    void buka();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-6 px-8 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-400/10 text-emerald-300 ring-1 ring-emerald-300/15">
        <Ikon nama="rumah" className="h-8 w-8" />
      </span>
      <div>
        <h1 className="text-2xl font-semibold">Daily Tracker</h1>
        <p className="mt-1 text-sm text-slate-400">Locked. Use Face ID or your fingerprint to open.</p>
      </div>
      <button onClick={buka} disabled={sibuk} className="w-full rounded-2xl bg-emerald-500 py-4 text-lg font-semibold text-emerald-950 active:scale-[0.98] disabled:opacity-60">
        {sibuk ? "Waiting…" : "Unlock"}
      </button>
      {pesan && <p className="text-sm text-amber-200">{pesan}</p>}
      <form action={keluar}>
        <button className="text-xs text-slate-500 underline">Can’t unlock? Sign in with Google again</button>
      </form>
    </div>
  );
}
