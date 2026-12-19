"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Menjaga kunci tetap terbuka selama Nata aktif: tiap ada sentuhan/ketikan, ping server (dibatasi)
 * untuk memperpanjang waktu terbuka. Kalau diam melewati batas idle, atau app baru dibuka lagi dari
 * latar belakang setelah lewat batas, minta server menggambar ulang (yang kemudian menampilkan layar kunci).
 */
export function PenjagaKunci({ idleMenit, sisaMs }: { idleMenit: number; sisaMs: number }) {
  const router = useRouter();
  const idleMs = idleMenit * 60_000;
  const batas = useRef(Date.now() + sisaMs);
  const terakhirPing = useRef(Date.now());
  const sedangPing = useRef(false);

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

    const keLatarDepan = () => {
      if (document.visibilityState === "visible") periksa();
    };

    const peristiwa = ["pointerdown", "keydown", "touchstart", "scroll"] as const;
    peristiwa.forEach((e) => window.addEventListener(e, aktif, { passive: true }));
    document.addEventListener("visibilitychange", keLatarDepan);
    const timer = window.setInterval(periksa, 10_000);
    return () => {
      peristiwa.forEach((e) => window.removeEventListener(e, aktif));
      document.removeEventListener("visibilitychange", keLatarDepan);
      window.clearInterval(timer);
    };
  }, [idleMs, router]);

  return null;
}
