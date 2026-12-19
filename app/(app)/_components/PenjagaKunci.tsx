"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { bacaJedaKeluar } from "@/lib/kunci/klien.ts";
import { kunciSekarang } from "../kunci-actions.ts";

/**
 * Menjaga kunci:
 * 1. Selama Nata aktif, ping server (dibatasi) untuk memperpanjang waktu terbuka; diam melewati batas idle = terkunci.
 * 2. Kalau app ditinggal (layar HP dikunci atau pindah app) lebih lama dari jeda pilihan, kunci langsung saat kembali.
 *    Selama app di latar belakang, isinya ditutup supaya tidak terlihat di app switcher / sekilas saat dibuka lagi.
 */
export function PenjagaKunci({ idleMenit, sisaMs }: { idleMenit: number; sisaMs: number }) {
  const router = useRouter();
  const idleMs = idleMenit * 60_000;
  const batas = useRef(Date.now() + sisaMs);
  const terakhirPing = useRef(Date.now());
  const sedangPing = useRef(false);
  const hilangSejak = useRef<number | null>(null);
  const [tutup, setTutup] = useState(false);

  useEffect(() => {
    const jedaPing = Math.min(30_000, idleMs / 3);

    const periksa = () => {
      if (Date.now() >= batas.current) router.refresh();
    };

    const aktif = () => {
      const sekarang = Date.now();
      if (sekarang >= batas.current) return periksa();
      if (sedangPing.current || sekarang - terakhirPing.current < jedaPing) return;
      sedangPing.current = true;
      terakhirPing.current = sekarang;
      fetch("/api/kunci/ping", { method: "POST", credentials: "same-origin" })
        .then((r) => {
          if (r.ok) batas.current = Date.now() + idleMs;
          else router.refresh();
        })
        .catch(() => undefined)
        .finally(() => {
          sedangPing.current = false;
        });
    };

    const berubahTampil = () => {
      const jeda = bacaJedaKeluar();
      if (document.visibilityState === "hidden") {
        hilangSejak.current = Date.now();
        if (jeda >= 0) setTutup(true);
        return;
      }
      // Kembali ke app
      const pergi = hilangSejak.current;
      hilangSejak.current = null;
      if (jeda >= 0 && pergi != null && Date.now() - pergi >= jeda * 1000) {
        void kunciSekarang()
          .catch(() => undefined)
          .finally(() => router.refresh());
        window.setTimeout(() => setTutup(false), 4000); // jaga-jaga kalau offline
        return;
      }
      setTutup(false);
      periksa();
    };

    const peristiwa = ["pointerdown", "keydown", "touchstart", "scroll"] as const;
    peristiwa.forEach((e) => window.addEventListener(e, aktif, { passive: true }));
    document.addEventListener("visibilitychange", berubahTampil);
    const timer = window.setInterval(periksa, 10_000);
    return () => {
      peristiwa.forEach((e) => window.removeEventListener(e, aktif));
      document.removeEventListener("visibilitychange", berubahTampil);
      window.clearInterval(timer);
    };
  }, [idleMs, router]);

  return tutup ? <div className="fixed inset-0 z-[100] bg-[#0a0d12]" aria-hidden /> : null;
}
