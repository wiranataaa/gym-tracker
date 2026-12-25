"use client";

import { useState, useTransition } from "react";
import { IKON_METODE, LABEL_METODE, METODE, type Metode } from "@/lib/finance/metode.ts";
import { fmtRp } from "@/lib/finance/uang.ts";
import { hapusTxApp, ubahTxApp } from "./actions.ts";

export type TxView = {
  id: number;
  tanggal: string;
  tanggalLabel: string;
  jenis: "expense" | "income" | "transfer";
  jumlah: number;
  akunId: number;
  akunNama: string;
  keAkunNama: string | null;
  kategoriId: number | null;
  kategoriLabel: string;
  catatan: string | null;
  fotoUrl: string | null;
  metode: Metode | null;
  /** pembelian lewat paylater? */
  paylater: boolean;
  /** dicicil berapa bulan (1 = bayar penuh) */
  cicilan: number;
};
export type PilihanView = { id: number; label: string };

export function DaftarTx({ items, kategori, akun }: { items: TxView[]; kategori: { expense: PilihanView[]; income: PilihanView[] }; akun: { semua: PilihanView[]; bank: PilihanView[] } }) {
  if (items.length === 0) {
    return <p className="rounded-2xl border border-white/5 bg-white/[0.04] p-4 text-sm text-slate-400">Nothing logged this month yet. Add one above, or message the bot: warteg 25rb.</p>;
  }
  const perHari = new Map<string, TxView[]>();
  for (const t of items) perHari.set(t.tanggal, [...(perHari.get(t.tanggal) ?? []), t]);
  return (
    <div className="space-y-3">
      {[...perHari.entries()].map(([tgl, list]) => {
        const keluar = list.filter((t) => t.jenis === "expense").reduce((a, t) => a + t.jumlah, 0);
        return (
          <div key={tgl} className="rounded-2xl border border-white/5 bg-white/[0.04]">
            <div className="flex items-baseline justify-between px-4 pt-3 text-xs text-slate-400">
              <span>{list[0].tanggalLabel}</span>
              {keluar > 0 && <span>spent {fmtRp(keluar)}</span>}
            </div>
            <div className="divide-y divide-white/5">
              {list.map((t) => (
                <BarisTx key={`${t.id}-${t.kategoriId}-${t.akunId}-${t.metode}-${t.cicilan}`} t={t} kategori={kategori} akun={akun} />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function BarisTx({ t, kategori, akun }: { t: TxView; kategori: { expense: PilihanView[]; income: PilihanView[] }; akun: { semua: PilihanView[]; bank: PilihanView[] } }) {
  const [buka, setBuka] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const warna = t.jenis === "income" ? "text-emerald-300" : t.jenis === "transfer" ? "text-sky-300" : "text-slate-100";
  const tanda = t.jenis === "income" ? "+" : "";

  function jalan(fn: () => Promise<{ ok: boolean; error?: string }>) {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Failed");
    });
  }

  return (
    <div className="px-4 py-2.5">
      <button onClick={() => setBuka(!buka)} className="flex w-full items-center justify-between gap-3 text-left">
        <span className="min-w-0">
          <span className="block truncate text-sm">
            {t.jenis === "transfer" ? "Transfer" : t.kategoriLabel}
            {t.catatan ? <span className="text-slate-400"> · {t.catatan}</span> : null}
          </span>
          <span className="block text-xs text-slate-500">{t.jenis === "transfer" ? `${t.akunNama} → ${t.keAkunNama}` : `${t.akunNama}${t.metode ? ` · ${IKON_METODE[t.metode]} ${LABEL_METODE[t.metode]}` : ""}`}{t.fotoUrl ? " · photo" : ""}</span>
        </span>
        <span className={`shrink-0 text-sm font-medium ${warna}`}>
          {tanda}
          {fmtRp(t.jumlah)}
        </span>
      </button>
      {buka && (
        <div className="mt-2 space-y-2 border-t border-white/5 pt-2">
          {t.jenis !== "transfer" && (
            <div className="grid grid-cols-2 gap-2">
              <label className="col-span-2 text-xs text-slate-400">
                Paid how
                <select
                  disabled={pending}
                  value={t.metode ?? ""}
                  onChange={(e) => jalan(() => ubahTxApp(t.id, { metode: e.target.value || null }))}
                  className="mt-1 w-full rounded-xl bg-black/30 px-2 py-2 text-sm text-slate-100 outline-none ring-1 ring-white/10"
                >
                  <option value="">Not set</option>
                  {METODE.map((m) => (
                    <option key={m} value={m}>
                      {IKON_METODE[m]} {LABEL_METODE[m]}
                    </option>
                  ))}
                </select>
              </label>
              {t.jenis === "expense" && t.paylater && (
                <label className="col-span-2 text-xs text-slate-400">
                  Pay over
                  <select
                    disabled={pending}
                    value={t.cicilan}
                    onChange={(e) => jalan(() => ubahTxApp(t.id, { cicilan: Number(e.target.value) }))}
                    className="mt-1 w-full rounded-xl bg-black/30 px-2 py-2 text-sm text-slate-100 outline-none ring-1 ring-white/10"
                  >
                    {[1, 2, 3, 4, 5, 6, 9, 12, 18, 24].map((n) => (
                      <option key={n} value={n}>
                        {n === 1 ? "1 month (pay in full)" : `${n} months`}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="text-xs text-slate-400">
                Category
                <select
                  disabled={pending}
                  value={t.kategoriId ?? ""}
                  onChange={(e) => e.target.value && jalan(() => ubahTxApp(t.id, { kategoriId: Number(e.target.value) }))}
                  className="mt-1 w-full rounded-xl bg-black/30 px-2 py-2 text-sm text-slate-100 outline-none ring-1 ring-white/10"
                >
                  {t.kategoriId == null && <option value="">Uncategorized</option>}
                  {(t.jenis === "income" ? kategori.income : kategori.expense).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-slate-400">
                Account
                <select
                  disabled={pending}
                  value={t.akunId}
                  onChange={(e) => jalan(() => ubahTxApp(t.id, { akunId: Number(e.target.value) }))}
                  className="mt-1 w-full rounded-xl bg-black/30 px-2 py-2 text-sm text-slate-100 outline-none ring-1 ring-white/10"
                >
                  {(t.jenis === "income" ? akun.bank : akun.semua).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {t.fotoUrl && (
            <a href={t.fotoUrl} target="_blank" rel="noreferrer" className="inline-block text-xs text-emerald-300 underline">
              View receipt photo
            </a>
          )}
          {error && <p className="text-sm text-red-300">{error}</p>}
          <button disabled={pending} onClick={() => confirm("Delete this entry?") && jalan(() => hapusTxApp(t.id))} className="rounded-xl bg-red-500/15 px-3 py-2 text-sm text-red-200 disabled:opacity-50">
            Delete
          </button>
        </div>
      )}
    </div>
  );
}
