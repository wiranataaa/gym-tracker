"use client";

import { startRegistration } from "@simplewebauthn/browser";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { bacaJedaKeluar, JEDA_KELUAR_BAWAAN, KUNCI_JEDA_KELUAR, PILIHAN_JEDA_KELUAR } from "@/lib/kunci/klien.ts";
import { aturKunciApp, hapusKunciPhone, kunciSekarang, opsiDaftarKunci, selesaiDaftarKunci } from "../kunci-actions.ts";

type Hp = { id: number; nama: string; dibuat: string; terakhir: string | null };
const IDLE = [
  { menit: 1, label: "1 minute" },
  { menit: 5, label: "5 minutes" },
  { menit: 15, label: "15 minutes" },
  { menit: 60, label: "1 hour" },
];

export function KartuKunci({ siap, aktif, idleMenit, hp }: { siap: boolean; aktif: boolean; idleMenit: number; hp: Hp[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [idle, setIdle] = useState(idleMenit);
  const [nama, setNama] = useState("");
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null);
  const [hapusId, setHapusId] = useState<number | null>(null);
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

  const jalan = (fn: () => Promise<{ ok: boolean; error?: string }>, sukses: string) =>
    start(async () => {
      setPesan(null);
      const r = await fn();
      setPesan(r.ok ? { ok: true, teks: sukses } : { ok: false, teks: r.error ?? "Something went wrong" });
      if (r.ok) router.refresh();
    });

  async function daftar() {
    const o = await opsiDaftarKunci();
    if (!o.ok) return { ok: false, error: o.error };
    try {
      const respons = await startRegistration({ optionsJSON: o.opsi });
      return await selesaiDaftarKunci(respons, nama.trim() || "My phone");
    } catch (e) {
      const n = (e as { name?: string }).name;
      return { ok: false, error: n === "NotAllowedError" ? "Cancelled." : n === "InvalidStateError" ? "This phone is already registered." : "This browser can’t register Face ID or a fingerprint. Open the installed app instead." };
    }
  }

  if (!siap) {
    return (
      <section className="space-y-2 rounded-2xl border border-amber-300/20 bg-amber-400/10 p-4 text-sm">
        <p className="font-medium">App lock needs one setup step</p>
        <p className="text-slate-300">
          Run <b>supabase/026_kunci.sql</b> in Supabase (SQL Editor → New query → paste → Run). Claude Code will walk you through it.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-4 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <div>
        <p className="font-medium">App lock</p>
        <p className="mt-0.5 text-xs text-slate-400">Ask for Face ID or your fingerprint when the app is opened or has been idle for a while.</p>
      </div>

      <div className="space-y-2">
        <p className="text-xs uppercase tracking-wide text-slate-500">Phones that can unlock</p>
        {hp.length === 0 ? (
          <p className="text-sm text-slate-400">None yet. Register this phone below.</p>
        ) : (
          <ul className="space-y-2">
            {hp.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-3 rounded-xl bg-white/5 px-3 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="block truncate">{h.nama}</span>
                  <span className="block text-xs text-slate-500">
                    Added {h.dibuat}
                    {h.terakhir ? ` · last used ${h.terakhir}` : ""}
                  </span>
                </span>
                {hapusId === h.id ? (
                  <span className="flex shrink-0 gap-3 text-xs">
                    <button disabled={pending} onClick={() => jalan(() => hapusKunciPhone(h.id), "Removed.")} className="text-red-300">
                      Yes, remove
                    </button>
                    <button onClick={() => setHapusId(null)} className="text-slate-400">
                      Keep
                    </button>
                  </span>
                ) : (
                  <button onClick={() => setHapusId(h.id)} className="shrink-0 text-xs text-red-300/80">
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-2">
          <input value={nama} onChange={(e) => setNama(e.target.value)} maxLength={60} placeholder="Name, e.g. My iPhone" className="min-w-0 flex-1 rounded-xl bg-black/30 px-3 py-3 text-base text-slate-100 outline-none ring-1 ring-white/10 placeholder:text-slate-600 focus:ring-emerald-400/60" />
          <button disabled={pending} onClick={() => jalan(daftar, "Registered. Now turn the lock on.")} className="shrink-0 rounded-xl bg-white/10 px-4 font-medium active:bg-white/20 disabled:opacity-50">
            {pending ? "…" : "Register this phone"}
          </button>
        </div>
      </div>

      <label className="block text-xs text-slate-400">
        Lock after being idle for
        <select value={idle} onChange={(e) => setIdle(Number(e.target.value))} className="mt-1 w-full rounded-xl bg-black/30 px-3 py-3 text-base text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60">
          {IDLE.map((o) => (
            <option key={o.menit} value={o.menit}>
              {o.label}
            </option>
          ))}
        </select>
      </label>

      <label className="block text-xs text-slate-400">
        When I lock my phone or leave the app, lock it
        <select value={jedaKeluar} onChange={(e) => ubahJedaKeluar(Number(e.target.value))} className="mt-1 w-full rounded-xl bg-black/30 px-3 py-3 text-base text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60">
          {PILIHAN_JEDA_KELUAR.map((o) => (
            <option key={o.detik} value={o.detik}>
              {o.label}
            </option>
          ))}
        </select>
        <span className="mt-1 block text-slate-500">Saved on this phone only. Switching to another app counts as leaving too.</span>
      </label>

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
          <button disabled={pending || hp.length === 0} onClick={() => jalan(() => aturKunciApp(true, idle), "Lock is on.")} className="col-span-2 rounded-xl bg-emerald-500 py-3 font-semibold text-emerald-950 active:scale-[0.98] disabled:opacity-50">
            Turn lock on
          </button>
        )}
      </div>

      {aktif && (
        <button disabled={pending} onClick={() => start(async () => { await kunciSekarang(); router.refresh(); })} className="w-full rounded-xl bg-white/5 py-3 text-sm text-slate-300 active:bg-white/10">
          Lock now
        </button>
      )}

      <p className="text-sm">{aktif ? <span className="text-emerald-300">The lock is on.</span> : <span className="text-slate-400">The lock is off.</span>}</p>
      {pesan && <p className={`text-sm ${pesan.ok ? "text-emerald-300" : "text-red-300"}`}>{pesan.teks}</p>}
      <p className="text-xs text-slate-500">If Face ID ever fails, “Sign in with Google again” on the lock screen also opens the app. Passkeys are tied to this app’s web address.</p>
    </section>
  );
}
