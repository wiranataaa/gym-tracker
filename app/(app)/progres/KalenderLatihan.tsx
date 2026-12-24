import Link from "next/link";
import type { HariKalender, Kalender } from "@/lib/workout/kalender.ts";

const KOLOM = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Kalender bulan: hari latihan dibulati hijau (bisa di-tap ke detail sesi), kardio hari istirahat diberi garis biru. */
export function KalenderLatihan({ kalender, sebelum, sesudah }: { kalender: Kalender; sebelum: string | null; sesudah: string | null }) {
  const { hariLatihan, hariKardio } = kalender;
  return (
    <section className="rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <div className="flex items-center justify-between">
        <Panah href={sebelum} label="Previous month" simbol="‹" />
        <p className="font-medium">{kalender.label}</p>
        <Panah href={sesudah} label="Next month" simbol="›" />
      </div>

      <p className="mt-1 text-center text-sm text-slate-400">
        <b className="text-emerald-300">{hariLatihan}</b> {hariLatihan === 1 ? "workout day" : "workout days"}
        {hariKardio > 0 ? ` · ${hariKardio} cardio-only` : ""}
      </p>

      <div className="mt-3 grid grid-cols-7 gap-y-1.5 text-center">
        {KOLOM.map((k) => (
          <span key={k} className="text-[11px] uppercase tracking-wide text-slate-500">
            {k}
          </span>
        ))}
        {kalender.kotak.map((h, i) => (h ? <Hari key={h.tanggal} h={h} /> : <span key={`kosong-${i}`} />))}
      </div>

      <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Workout (tap to open)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full ring-2 ring-sky-400/70" /> Cardio only
        </span>
      </div>
    </section>
  );
}

function Hari({ h }: { h: HariKalender }) {
  const dasar = "mx-auto flex h-10 w-10 items-center justify-center rounded-full text-sm";
  const hariIni = h.hariIni ? "outline outline-2 outline-offset-2 outline-white/60" : "";
  if (h.sesiId !== null) {
    return (
      <Link href={`/riwayat/${h.sesiId}`} aria-label={`Workout on ${h.tanggal}`} className={`${dasar} ${hariIni} bg-emerald-500 font-semibold text-emerald-950 active:scale-95`}>
        {h.angka}
      </Link>
    );
  }
  const warna = h.kardio ? "ring-2 ring-inset ring-sky-400/70 text-slate-100" : h.depan ? "text-slate-600" : "text-slate-300";
  return <span className={`${dasar} ${hariIni} ${warna}`}>{h.angka}</span>;
}

function Panah({ href, label, simbol }: { href: string | null; label: string; simbol: string }) {
  const kotak = "flex h-9 w-9 items-center justify-center rounded-xl text-lg";
  return href ? (
    <Link href={href} scroll={false} aria-label={label} className={`${kotak} bg-white/[0.06] active:bg-white/15`}>
      {simbol}
    </Link>
  ) : (
    <span aria-hidden className={`${kotak} text-slate-700`}>
      {simbol}
    </span>
  );
}
