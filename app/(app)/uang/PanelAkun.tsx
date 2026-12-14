"use client";

import { useState, useTransition } from "react";
import { fmtRp } from "@/lib/finance/uang.ts";
import { akunUtamaApp, aturSaldoApp, nonaktifAkunApp, tambahAkunApp } from "./actions.ts";

export type AkunView = { id: number; nama: string; jenis: "bank" | "paylater" | "cash"; saldo: number; utama: boolean };

export function PanelAkun({ akun }: { akun: AkunView[] }) {
  const [tambah, setTambah] = useState(false);
  return (
    <div className="space-y-2">
      <div className="divide-y divide-white/5 rounded-2xl border border-white/5 bg-white/[0.04]">
        {akun.map((a) => (
          <BarisAkun key={`${a.id}-${a.saldo}-${a.utama}`} a={a} />
        ))}
      </div>
      {tambah ? <FormAkun onSelesai={() => setTambah(false)} /> : (
        <button onClick={() => setTambah(true)} className="w-full rounded-xl bg-white/10 py-2.5 text-sm">
          ➕ Add account
        </button>
      )}
      <p className="px-1 text-xs text-slate-500">
        Balances come from what you log. Set each real balance once (tap Set), then keep logging and it stays right. For paylater, set the amount you owe. If a number drifts, just set it again.
      </p>
    </div>
  );
}

function BarisAkun({ a }: { a: AkunView }) {
  const [edit, setEdit] = useState(false);
  const [nilai, setNilai] = useState(String(a.saldo));
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function jalan(fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Failed");
      else after?.();
    });
  }

  const pl = a.jenis === "paylater";
  return (
    <div className="px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">
            {pl ? "💳" : "🏦"} {a.nama}
            {a.utama && <span className="ml-2 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] text-emerald-200">default</span>}
          </p>
          <p className="text-xs text-slate-500">{pl ? "you owe" : "balance"}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-sm font-semibold ${pl && a.saldo > 0 ? "text-amber-200" : ""}`}>{fmtRp(a.saldo)}</span>
          <button onClick={() => setEdit(!edit)} className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs">
            {edit ? "Close" : "Set"}
          </button>
        </div>
      </div>
      {edit && (
        <div className="mt-2 space-y-2">
          <div className="flex gap-2">
            <input
              value={nilai}
              onChange={(e) => setNilai(e.target.value)}
              inputMode="decimal"
              onFocus={(e) => e.currentTarget.select()}
              placeholder={pl ? "amount you owe" : "real balance, e.g. 3.500.000"}
              className="min-w-0 flex-1 rounded-xl bg-black/30 px-3 py-2.5 text-sm text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60"
            />
            <button disabled={pending} onClick={() => jalan(() => aturSaldoApp(a.id, nilai), () => setEdit(false))} className="rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-emerald-950 disabled:opacity-50">
              {pending ? "…" : "Save"}
            </button>
          </div>
          <div className="flex gap-2">
            {!pl && !a.utama && (
              <button disabled={pending} onClick={() => jalan(() => akunUtamaApp(a.id))} className="rounded-lg bg-white/10 px-3 py-1.5 text-xs disabled:opacity-50">
                Make default
              </button>
            )}
            <button disabled={pending} onClick={() => confirm(`Hide ${a.nama}? Its past entries stay.`) && jalan(() => nonaktifAkunApp(a.id))} className="rounded-lg bg-red-500/15 px-3 py-1.5 text-xs text-red-200 disabled:opacity-50">
              Hide account
            </button>
          </div>
        </div>
      )}
      {error && <p className="mt-1 text-sm text-red-300">{error}</p>}
    </div>
  );
}

function FormAkun({ onSelesai }: { onSelesai: () => void }) {
  const [nama, setNama] = useState("");
  const [jenis, setJenis] = useState<"bank" | "paylater" | "cash">("bank");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-2 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <input value={nama} onChange={(e) => setNama(e.target.value)} maxLength={30} placeholder="Name, e.g. Mandiri" className="w-full rounded-xl bg-black/30 px-3 py-2.5 text-sm text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60" />
      <select value={jenis} onChange={(e) => setJenis(e.target.value as typeof jenis)} className="w-full rounded-xl bg-black/30 px-3 py-2.5 text-sm text-slate-100 outline-none ring-1 ring-white/10">
        <option value="bank">Bank / e-wallet (money you have)</option>
        <option value="paylater">Paylater / credit (money you owe)</option>
        <option value="cash">Cash</option>
      </select>
      {error && <p className="text-sm text-red-300">{error}</p>}
      <div className="flex gap-2">
        <button
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await tambahAkunApp(nama, jenis);
              if (!r.ok) setError(r.error);
              else onSelesai();
            })
          }
          className="flex-1 rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-emerald-950 disabled:opacity-50"
        >
          {pending ? "…" : "Add"}
        </button>
        <button onClick={onSelesai} className="rounded-xl bg-white/10 px-4 text-sm">
          Cancel
        </button>
      </div>
      <p className="text-xs text-slate-500">In the bot you can name it by its name, e.g. “makan 25rb mandiri”.</p>
    </div>
  );
}
