"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavBawah } from "./NavBawah.tsx";
import { NavUang } from "./NavUang.tsx";
import { TimerIstirahat } from "./TimerIstirahat.tsx";

/** Bagian aplikasi dari alamatnya: launcher ("/"), Money ("/uang..."), selain itu Gym. */
export function bagianApp(path: string): "home" | "money" | "gym" {
  // Settings berlaku untuk semua aplikasi, jadi tampil seperti layar utama (tanpa menu bawah)
  if (path === "/" || path === "/pengaturan" || path.startsWith("/pengaturan/")) return "home";
  if (path === "/uang" || path.startsWith("/uang/")) return "money";
  return "gym";
}

/** Judul di kiri header + tombol pindah aplikasi. */
export function HeaderKiri() {
  const bagian = bagianApp(usePathname());
  const judul = bagian === "money" ? { ikon: "💰", teks: "Money Tracker" } : bagian === "gym" ? { ikon: "🏋️", teks: "Gym Tracker" } : { ikon: "🏠", teks: "My Trackers" };
  return (
    <div className="flex items-center gap-2">
      <span className="text-xl">{judul.ikon}</span>
      <span className="font-semibold">{judul.teks}</span>
      {bagian !== "home" && (
        <Link href="/" className="ml-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs text-slate-300 active:bg-white/20" aria-label="Switch app">
          ⇄ Apps
        </Link>
      )}
    </div>
  );
}

/** Ikon pengaturan, ada di semua bagian aplikasi. */
export function GearGym() {
  return (
    <Link href="/pengaturan" aria-label="Settings" className="rounded-lg px-3 py-1.5 text-lg active:bg-white/10">
      ⚙️
    </Link>
  );
}

/** Menu bawah dan timer istirahat sesuai bagian aplikasi. */
export function MenuBawah() {
  const bagian = bagianApp(usePathname());
  if (bagian === "home") return null;
  if (bagian === "money") return <NavUang />;
  return (
    <>
      <TimerIstirahat />
      <NavBawah />
    </>
  );
}
