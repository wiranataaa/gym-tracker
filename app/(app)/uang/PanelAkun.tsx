"use client";

import { useState, useTransition } from "react";
import { bacaRp, fmtRp } from "@/lib/finance/uang.ts";
import type { InfoCicilan } from "@/lib/finance/tagihan.ts";
import { FUNGSI, IKON_FUNGSI, LABEL_FUNGSI, type Fungsi } from "@/lib/finance/metode.ts";
import { akunUtamaApp, aturFungsiApp, aturJatuhTempoApp, hapusCicilanApp, tambahCicilanLamaApp, aturSaldoApp, nonaktifAkunApp, tambahAkunApp } from "./actions.ts";

export type AkunView = { id: number; nama: string; jenis: "bank" | "paylater" | "cash"; saldo: number; utama: boolean; fungsi: Fungsi; jatuhTempo: number | null; tempoBerikut: string; cicilan: InfoCicilan[] };

export function PanelAkun({ akun }: { akun: AkunView[] }) {
  const [tambah, setTambah] = useState(false);
  return (
    <div className="space-y-2">
      {[...FUNGSI, "paylater" as const].map((g) => {
        const isi = g === "paylater" ? akun.filter((a) => a.jenis === "paylater") : akun.filter((a) => a.jenis !== "paylater" && a.fungsi === g);
        if (isi.length === 0 && (g === "other" || g === "paylater")) return null;
        const total = isi.reduce((t, a) => t + a.saldo, 0);
        return (
          <div key={g} className="space-y-1.5">
            <div className="flex items-baseline justify-between px-1 text-sm">
              <span className="font-medium text-slate-300">{g === "paylater" ? "💳 Paylater (you owe)" : `${IKON_FUNGSI[g]} ${LABEL_FUNGSI[g]}`}</span>
              <span className="text-slate-400">{fmtRp(total)}</span>
            </div>
            {isi.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-white/10 p-3 text-xs text-slate-500">No account here yet. Pick this on an account below (tap Set → Purpose).</p>
            ) : (
              <div className="divide-y divide-white/5 rounded-2xl border border-white/5 bg-white/[0.04]">
                {isi.map((a) => (
                  <BarisAkun key={`${a.id}-${a.saldo}-${a.utama}-${a.fungsi}-${a.jatuhTempo}-${a.cicilan.map((c) => `${c.rencanaId}:${c.sisaBulan}`).join(",")}`} a={a} />
                ))}
              </div>
            )}
          </div>
        );
      })}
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
  const [hari, setHari] = useState(a.jatuhTempo ? String(a.jatuhTempo) : "");
  return (
    <div className="px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">
            {pl ? "💳" : "🏦"} {a.nama}
            {a.utama && <span className="ml-2 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] text-emerald-200">default</span>}
          </p>
          <p className="text-xs text-slate-500">{pl ? `you owe${a.jatuhTempo ? ` · due on the ${a.jatuhTempo}${a.jatuhTempo > 28 ? " (or the last day of shorter months)" : ""}` : " · due date not set"}` : "balance"}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-sm font-semibold ${pl && a.saldo > 0 ? "text-amber-200" : ""}`}>{fmtRp(a.saldo)}</span>
          <button onClick={() => setEdit(!edit)} className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs">
            {edit ? "Close" : "Set"}
          </button>
        </div>
      </div>
      {pl && a.cicilan.length > 0 && (
        <div className="mt-2 space-y-1 rounded-xl bg-black/20 p-2.5 text-xs text-slate-300">
          <p className="text-slate-400">📆 Installments left</p>
          {a.cicilan.map((c) => (
            <div key={c.rencanaId} className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate">
                {c.catatan || "Installment"} · {c.sisaBulan} mo · {fmtRp(c.sisaJumlah)}
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="text-slate-500">{fmtRp(c.perBulan)}/mo</span>
                {c.lama && (
                  <button disabled={pending} onClick={() => confirm("Remove this installment plan? Your debt amount stays as it is.") && jalan(() => hapusCicilanApp(c.rencanaId))} className="text-red-300 underline">
                    remove
                  </button>
                )}
              </span>
            </div>
          ))}
        </div>
      )}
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
          {pl && (
            <div className="flex items-end gap-2">
              <label className="block flex-1 text-xs text-slate-400">
                Bill is due on day of month (1-31)
                <input
                  value={hari}
                  onChange={(e) => setHari(e.target.value)}
                  inputMode="numeric"
                  placeholder="e.g. 30"
                  className="mt-1 w-full rounded-xl bg-black/30 px-3 py-2.5 text-sm text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60"
                />
              </label>
              <button disabled={pending} onClick={() => jalan(() => aturJatuhTempoApp(a.id, hari))} className="rounded-xl bg-white/10 px-4 py-2.5 text-sm disabled:opacity-50">
                Save
              </button>
            </div>
          )}
          {pl && <FormCicilanLama a={a} />}
          {!pl && (
            <label className="block text-xs text-slate-400">
              Purpose
              <select
                disabled={pending}
                value={a.fungsi}
                onChange={(e) => jalan(() => aturFungsiApp(a.id, e.target.value))}
                className="mt-1 w-full rounded-xl bg-black/30 px-3 py-2.5 text-sm text-slate-100 outline-none ring-1 ring-white/10"
              >
                {FUNGSI.map((f) => (
                  <option key={f} value={f}>
                    {IKON_FUNGSI[f]} {LABEL_FUNGSI[f]}
                  </option>
                ))}
              </select>
            </label>
          )}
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

function FormCicilanLama({ a }: { a: AkunView }) {
  const [buka, setBuka] = useState(false);
  const [nama, setNama] = useState("");
  const [sisa, setSisa] = useState("");
  const [bulan, setBulan] = useState("2");
  const [tempo, setTempo] = useState(a.tempoBerikut);
  const [tambah, setTambah] = useState<boolean | null>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const n = bacaRp(sisa);
  const bln = Number(bulan);
  const otomatisTambah = n != null ? a.saldo < n : true;
  const pakaiTambah = tambah ?? otomatisTambah;
  const input = "mt-1 w-full rounded-xl bg-black/30 px-3 py-2.5 text-sm text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60";

  if (!buka) {
    return (
      <button onClick={() => setBuka(true)} className="w-full rounded-xl bg-white/10 py-2.5 text-sm">
        ➕ Add an installment I already have
      </button>
    );
  }
  return (
    <div className="space-y-2 rounded-xl bg-black/20 p-3">
      <p className="text-xs text-slate-400">Money you still have to pay on this paylater, split over the coming months (e.g. 2jt left over 2 months).</p>
      <label className="block text-xs text-slate-400">
        What it is
        <input value={nama} onChange={(e) => setNama(e.target.value)} maxLength={40} placeholder="e.g. Flight tickets" className={input} />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-xs text-slate-400">
          Still to pay (Rp)
          <input value={sisa} onChange={(e) => setSisa(e.target.value)} inputMode="decimal" placeholder="2jt" className={input} />
        </label>
        <label className="block text-xs text-slate-400">
          Months left
          <input value={bulan} onChange={(e) => setBulan(e.target.value)} inputMode="numeric" className={input} />
        </label>
      </div>
      <label className="block text-xs text-slate-400">
        Next due date
        <input type="date" value={tempo} onChange={(e) => setTempo(e.target.value)} className={input} />
      </label>
      {n != null && bln >= 1 && <p className="text-xs text-slate-500">About {fmtRp(Math.floor(n / bln))} a month.</p>}
      <label className="flex items-start gap-2 text-xs text-slate-300">
        <input type="checkbox" checked={pakaiTambah} onChange={(e) => setTambah(e.target.checked)} className="mt-0.5 size-4 accent-emerald-500" />
        <span>Add this to the amount I owe on {a.nama} (leave it off if you already set that amount to include it). Now: {fmtRp(a.saldo)}.</span>
      </label>
      {error && <p className="text-sm text-red-300">{error}</p>}
      <div className="flex gap-2">
        <button
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await tambahCicilanLamaApp({ akunId: a.id, catatan: nama, sisa, bulan: bln, jatuhTempoPertama: tempo, tambahKeHutang: pakaiTambah });
              if (!r.ok) setError(r.error);
              else {
                setBuka(false);
                setNama("");
                setSisa("");
              }
            })
          }
          className="flex-1 rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-emerald-950 disabled:opacity-50"
        >
          {pending ? "…" : "Add installment"}
        </button>
        <button onClick={() => setBuka(false)} className="rounded-xl bg-white/10 px-4 text-sm">
          Cancel
        </button>
      </div>
    </div>
  );
}
