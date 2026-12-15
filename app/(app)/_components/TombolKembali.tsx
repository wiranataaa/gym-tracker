"use client";

import { useRouter } from "next/navigation";

/** Kembali ke halaman sebelumnya (Gym, Money, atau layar utama); kalau dibuka langsung, ke layar utama. */
export function TombolKembali() {
  const router = useRouter();
  return (
    <button
      onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
      className="text-sm text-slate-400"
    >
      ← Back
    </button>
  );
}
