"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { keluar } from "../actions.ts";
import { bukaDenganPasscode } from "../kunci-actions.ts";
import { Ikon } from "./Ikon.tsx";

const TOMBOL = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

function format(detik: number): string {
  const m = Math.floor(detik / 60);
  const s = detik % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function LayarKunci({ panjang }: { panjang: number }) {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [pesan, setPesan] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [sampai, setSampai] = useState<number | null>(null);
  const [sekarang, setSekarang] = useState(() => Date.now());

  // Hitung mundur kalau terlalu banyak salah
  useEffect(() => {
    if (!sampai) return;
    const t = setInterval(() => {
      const n = Date.now();
      setSekarang(n);
      if (n >= sampai) {
        setSampai(null);
        setPesan(null);
      }
    }, 500);
    return () => clearInterval(t);
  }, [sampai]);

  const sisaDetik = sampai ? Math.max(0, Math.ceil((sampai - sekarang) / 1000)) : 0;
  const tertahan = sisaDetik > 0;

  function kirim(isi: string) {
    start(async () => {
      const r = await bukaDenganPasscode(isi);
      if (r.ok) {
        router.refresh();
        return;
      }
      setPin("");
      setPesan(r.error);
      if (r.tunggu) {
        setSekarang(Date.now());
        setSampai(Date.now() + r.tunggu * 1000);
      }
    });
  }

  function ketik(d: string) {
    if (pending || tertahan || pin.length >= panjang) return;
    const baru = pin + d;
    setPin(baru);
    setPesan(null);
    if (baru.length === panjang) kirim(baru);
  }

  const hapus = () => {
    if (pending || tertahan) return;
    setPin(pin.slice(0, -1));
  };

  const tombol = "flex h-16 items-center justify-center rounded-full bg-white/[0.06] text-2xl font-medium text-slate-100 transition active:scale-95 active:bg-white/15 disabled:opacity-40";

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-sm flex-col items-center justify-center gap-7 px-8 pb-[env(safe-area-inset-bottom)] text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-400/10 text-emerald-300 ring-1 ring-emerald-300/15">
        <Ikon nama="rumah" className="h-8 w-8" />
      </span>
      <div>
        <h1 className="text-2xl font-semibold">Daily Tracker</h1>
        <p className="mt-1 text-sm text-slate-400">Enter your passcode</p>
      </div>

      <div className="flex h-4 items-center gap-3" aria-label={`${pin.length} of ${panjang} digits entered`}>
        {Array.from({ length: panjang }, (_, i) => (
          <span key={i} className={`h-3.5 w-3.5 rounded-full transition ${i < pin.length ? "scale-110 bg-emerald-300" : "bg-white/15"}`} />
        ))}
      </div>

      <p className="min-h-5 text-sm text-amber-200" role="status">
        {tertahan ? `${pesan?.split(".")[0] ?? "Too many tries"}. Try again in ${format(sisaDetik)}.` : pesan}
      </p>

      <div className="grid w-full grid-cols-3 gap-3">
        {TOMBOL.map((d) => (
          <button key={d} onClick={() => ketik(d)} disabled={pending || tertahan} className={tombol}>
            {d}
          </button>
        ))}
        <span />
        <button onClick={() => ketik("0")} disabled={pending || tertahan} className={tombol}>
          0
        </button>
        <button onClick={hapus} disabled={pending || tertahan || pin.length === 0} className="flex h-16 items-center justify-center rounded-full text-sm text-slate-400 active:text-slate-200 disabled:opacity-30" aria-label="Delete last digit">
          Delete
        </button>
      </div>

      <form action={keluar}>
        <button className="text-xs text-slate-500 underline">Forgot it? Sign in with Google again</button>
      </form>
    </div>
  );
}
