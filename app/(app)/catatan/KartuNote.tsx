"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { arsipNoteApp, hapusNoteApp, pinNoteApp, ubahNoteApp } from "./actions.ts";

export type NoteView = { id: number; kind: "note" | "idea" | "quote"; body: string; tags: string[]; pinned: boolean; archived: boolean; tanggal: string };

const LABEL = { note: "Note", idea: "Idea", quote: "Quote" } as const;
const WARNA = { note: "bg-white/10 text-slate-300", idea: "bg-amber-400/15 text-amber-200", quote: "bg-sky-400/15 text-sky-200" } as const;

export function KartuNote({ n, kompak = false }: { n: NoteView; kompak?: boolean }) {
  const [ubah, setUbah] = useState(false);
  const [jenis, setJenis] = useState(n.kind);
  const [teks, setTeks] = useState(n.body);
  const [buka, setBuka] = useState(false);
  const [hapus, setHapus] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const jalan = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Something went wrong");
      else {
        setUbah(false);
        setHapus(false);
      }
    });

  const panjang = n.body.length > 220 || n.body.split("\n").length > 4;

  if (ubah) {
    return (
      <div className="space-y-2 rounded-2xl border border-emerald-300/20 bg-white/[0.04] p-4">
        <div className="flex gap-1.5">
          {(["note", "idea", "quote"] as const).map((k) => (
            <button key={k} onClick={() => setJenis(k)} className={`rounded-full px-3 py-1 text-xs ${jenis === k ? "bg-emerald-400/15 text-emerald-200" : "bg-white/5 text-slate-400"}`}>
              {LABEL[k]}
            </button>
          ))}
        </div>
        <textarea value={teks} onChange={(e) => setTeks(e.target.value)} rows={5} maxLength={5000} className="w-full rounded-xl bg-black/30 px-3 py-2.5 text-base text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60" />
        {error && <p className="text-sm text-red-300">{error}</p>}
        <div className="grid grid-cols-2 gap-2">
          <button disabled={pending} onClick={() => jalan(() => ubahNoteApp(n.id, jenis, teks))} className="rounded-xl bg-emerald-500 py-2.5 font-semibold text-emerald-950 disabled:opacity-50">
            {pending ? "Saving…" : "Save"}
          </button>
          <button onClick={() => { setUbah(false); setTeks(n.body); setJenis(n.kind); }} className="rounded-xl bg-white/10 py-2.5">
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <article className="rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] ${WARNA[n.kind]}`}>{LABEL[n.kind]}</span>
          {n.pinned && <span className="text-[11px] text-emerald-300">Pinned</span>}
        </div>
        <span className="text-xs text-slate-500">{n.tanggal}</span>
      </div>
      <p className={`mt-2 whitespace-pre-wrap break-words text-[15px] leading-relaxed ${n.kind === "quote" ? "italic text-slate-200" : "text-slate-100"} ${!buka && panjang ? "line-clamp-4" : ""}`}>{n.body}</p>
      {panjang && (
        <button onClick={() => setBuka(!buka)} className="mt-1 text-xs text-slate-500">
          {buka ? "Show less" : "Show more"}
        </button>
      )}
      {n.tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {n.tags.map((t) => (
            <Link key={t} href={`/catatan/notes?tag=${encodeURIComponent(t)}`} className="rounded-full bg-white/5 px-2.5 py-0.5 text-xs text-slate-400">
              #{t}
            </Link>
          ))}
        </div>
      )}
      {!kompak && (
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-white/5 pt-2.5 text-xs text-slate-400">
          {!n.archived && (
            <button disabled={pending} onClick={() => jalan(() => pinNoteApp(n.id, !n.pinned))}>
              {n.pinned ? "Unpin" : "Pin"}
            </button>
          )}
          <button onClick={() => setUbah(true)}>Edit</button>
          <button disabled={pending} onClick={() => jalan(() => arsipNoteApp(n.id, !n.archived))}>
            {n.archived ? "Restore" : "Archive"}
          </button>
          {hapus ? (
            <span className="flex gap-3">
              <button disabled={pending} onClick={() => jalan(() => hapusNoteApp(n.id))} className="text-red-300">
                Yes, delete
              </button>
              <button onClick={() => setHapus(false)}>Keep</button>
            </span>
          ) : (
            <button onClick={() => setHapus(true)} className="text-red-300/80">
              Delete
            </button>
          )}
        </div>
      )}
      {error && <p className="mt-2 text-sm text-red-300">{error}</p>}
    </article>
  );
}
