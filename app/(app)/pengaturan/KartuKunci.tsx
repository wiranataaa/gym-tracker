"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { bacaJedaKeluar, JEDA_KELUAR_BAWAAN, KUNCI_JEDA_KELUAR, PILIHAN_JEDA_KELUAR } from "@/lib/kunci/klien.ts";
import { aturKunciApp, aturPasscodeApp, kunciSekarang } from "../kunci-actions.ts";

const IDLE = [
  { menit: 1, label: "1 minute" },
  { menit: 5, label: "5 minutes" },
  { menit: 15, label: "15 minutes" },
  { menit: 60, label: "1 hour" },
];

const kotak = "mt-1 w-full rounded-xl bg-black/30 px-3 py-3 text-base text-slate-100 outline-none ring-1 ring-white/10 placeholder:text-slate-600 focus:ring-emerald-400/60";

export function KartuKunci({ siap, aktif, adaPin, panjangPin, idleMenit }: { siap: boolean; aktif: boolean; adaPin: boolean; panjangPin: number; idleMenit: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [idle, setIdle] = useState(idleMenit);
  const [pin, setPin] = useState("");
  const [ulang, setUlang] = useState("");
  const [ubahPin, setUbahPin] = useState(false);
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null);
  const [jedaKeluar, setJedaKeluar] = useState<number>(JEDA_KELUAR_BAWAAN);
  useEffect(() => setJedaKeluar(bacaJedaKeluar()), []);
  const ubahJedaKeluar = (detik: number) => {
    setJedaKeluar(detik);
    try {
      window.localStorage.setItem(KUNCI_JEDA_KELUAR, String(detik));
    } catch {
      // penyimpanan browser diblokir: pengaturan ini tidak tersimpan
    }
  };

  const jalan = (fn: () => Promise<{ ok: boolean; error?: string }>, sukses: string, sesudah?: () => void) =>
    start(async () => {
      setPesan(null);
      const r = await fn();
      setPesan(r.ok ? { ok: true, teks: sukses } : { ok: false, teks: r.error ?? "Something went wrong" });
      if (r.ok) {
        sesudah?.();
        router.refresh();
      }
    });

  const angka = (s: string) => s.replace(/\D/g, "").slice(0, 8);

  if (!siap) {
    return (
      <section className="space-y-2 rounded-2xl border border-amber-300/20 bg-amber-400/10 p-4 text-sm">
        <p className="font-medium">App lock needs one setup step</p>
        <p className="text-slate-300">
          Run <b>supabase/028_kunci_passcode.sql</b> in Supabase (SQL Editor → New query → paste → Run). Claude Code will walk you through it.
        </p>
      </section>
    );
  }

  const formPin = !adaPin || ubahPin;

  return (
    <section className="space-y-4 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <div>
        <p className="font-medium">App lock</p>
        <p className="mt-0.5 text-xs text-slate-400">Ask for your passcode when the app is opened or has been idle for a while.</p>
      </div>

      {formPin ? (
        <div className="space-y-2">
          <label className="block text-xs text-slate-400">
            {adaPin ? "New passcode" : "Passcode"} (4 to 8 digits)
            <input value={pin} onChange={(e) => setPin(angka(e.target.value))} type="password" inputMode="numeric" autoComplete="new-password" placeholder="••••" className={kotak} />
          </label>
          <label className="block text-xs text-slate-400">
            Type it again
            <input value={ulang} onChange={(e) => setUlang(angka(e.target.value))} type="password" inputMode="numeric" autoComplete="new-password" placeholder="••••" className={kotak} />
          </label>
        </div>
      ) : (
        <p className="text-sm text-slate-300">
          Your passcode is set ({panjangPin} digits).{" "}
          <button onClick={() => setUbahPin(true)} className="text-emerald-300 underline">
            Change it
          </button>
        </p>
      )}

      <label className="block text-xs text-slate-400">
        Lock after being idle for
        <select value={idle} onChange={(e) => setIdle(Number(e.target.value))} className={kotak}>
          {IDLE.map((o) => (
            <option key={o.menit} value={o.menit}>
              {o.label}
            </option>
          ))}
        </select>
      </label>

      <label className="block text-xs text-slate-400">
        When I lock my phone or leave the app, lock it
        <select value={jedaKeluar} onChange={(e) => ubahJedaKeluar(Number(e.target.value))} className={kotak}>
          {PILIHAN_JEDA_KELUAR.map((o) => (
            <option key={o.detik} value={o.detik}>
              {o.label}
            </option>
          ))}
        </select>
        <span className="mt-1 block text-slate-500">Saved on this phone only. Switching to another app counts as leaving too.</span>
      </label>

      {formPin ? (
        <div className="grid grid-cols-1 gap-2">
          <button
            disabled={pending || pin.length < 4 || ulang.length < 4}
            onClick={() => jalan(() => aturPasscodeApp(pin, ulang, idle), adaPin ? "Passcode changed." : "Passcode set. The lock is on.", () => { setPin(""); setUlang(""); setUbahPin(false); })}
            className="rounded-xl bg-emerald-500 py-3 font-semibold text-emerald-950 active:scale-[0.98] disabled:opacity-50"
          >
            {pending ? "Saving…" : adaPin ? "Save new passcode" : "Set passcode and turn lock on"}
          </button>
          {ubahPin && (
            <button onClick={() => { setUbahPin(false); setPin(""); setUlang(""); }} className="rounded-xl bg-white/5 py-3 text-sm text-slate-300 active:bg-white/10">
              Cancel
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {aktif ? (
            <>
              <button disabled={pending} onClick={() => jalan(() => aturKunciApp(true, idle), "Saved.")} className="rounded-xl bg-white/10 py-3 font-medium active:bg-white/20 disabled:opacity-50">
                Save time
              </button>
              <button disabled={pending} onClick={() => jalan(() => aturKunciApp(false, idle), "Lock turned off.")} className="rounded-xl bg-red-500/15 py-3 text-red-200 active:bg-red-500/25 disabled:opacity-50">
                Turn lock off
              </button>
            </>
          ) : (
            <button disabled={pending} onClick={() => jalan(() => aturKunciApp(true, idle), "Lock is on.")} className="col-span-2 rounded-xl bg-emerald-500 py-3 font-semibold text-emerald-950 active:scale-[0.98] disabled:opacity-50">
              Turn lock on
            </button>
          )}
        </div>
      )}

      {aktif && !formPin && (
        <button disabled={pending} onClick={() => start(async () => { await kunciSekarang(); router.refresh(); })} className="w-full rounded-xl bg-white/5 py-3 text-sm text-slate-300 active:bg-white/10">
          Lock now
        </button>
      )}

      <p className="text-sm">{aktif ? <span className="text-emerald-300">The lock is on.</span> : <span className="text-slate-400">The lock is off.</span>}</p>
      {pesan && <p className={`text-sm ${pesan.ok ? "text-emerald-300" : "text-red-300"}`}>{pesan.teks}</p>}
      <p className="text-xs text-slate-500">After 5 wrong tries in a row you have to wait a minute, and longer after that. If you forget the passcode, “Forgot it? Sign in with Google again” on the lock screen opens the app, and then you can set a new one here.</p>
    </section>
  );
}
