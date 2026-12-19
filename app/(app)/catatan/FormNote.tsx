"use client";

import { useState, useTransition } from "react";
import { simpanNoteApp } from "./actions.ts";

const JENIS = [
  { nilai: "note", label: "Note", hint: "Write anything. Use #tags to find it later." },
  { nilai: "idea", label: "Idea", hint: "An idea worth coming back to. #content #business" },
  { nilai: "quote", label: "Quote", hint: "A line worth keeping, and who said it." },
] as const;

/** Kotak tulis cepat: pilih jenis, ketik, simpan. Ctrl/Cmd+Enter juga menyimpan. */
export function FormNote({ fokus = false }: { fokus?: boolean }) {
  const [jenis, setJenis] = useState<(typeof JENIS)[number]["nilai"]>("note");
  const [teks, setTeks] = useState("");
  const [pending, start] = useTransition();
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null);

  function simpan() {
    if (!teks.trim() || pending) return;
    setPesan(null);
    start(async () => {
      const r = await simpanNoteApp(jenis, teks);
      if (r.ok) {
        setTeks("");
        setPesan({ ok: true, teks: "Saved." });
      } else setPesan({ ok: false, teks: r.error });
    });
  }

  return (
    <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <div className="flex gap-1.5">
        {JENIS.map((j) => (
          <button
            key={j.nilai}
            type="button"
            onClick={() => setJenis(j.nilai)}
            className={`rounded-full px-3.5 py-1.5 text-sm ${jenis === j.nilai ? "bg-emerald-400/15 text-emerald-200 ring-1 ring-emerald-300/30" : "bg-white/5 text-slate-400"}`}
          >
            {j.label}
          </button>
        ))}
      </div>
      <textarea
        value={teks}
        onChange={(e) => setTeks(e.target.value)}
        onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === "Enter" && simpan()}
        autoFocus={fokus}
        rows={3}
        maxLength={5000}
        placeholder={JENIS.find((j) => j.nilai === jenis)!.hint}
        className="w-full resize-none rounded-xl bg-black/30 px-3 py-3 text-base text-slate-100 outline-none ring-1 ring-white/10 placeholder:text-slate-600 focus:ring-emerald-400/60"
      />
      <div className="flex items-center gap-3">
        <button disabled={pending || !teks.trim()} onClick={simpan} className="rounded-xl bg-emerald-500 px-5 py-2.5 font-semibold text-emerald-950 active:scale-[0.98] disabled:opacity-50">
          {pending ? "Saving…" : "Save"}
        </button>
        {pesan && <span className={`text-sm ${pesan.ok ? "text-emerald-300" : "text-red-300"}`}>{pesan.teks}</span>}
      </div>
    </section>
  );
}
