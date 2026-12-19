"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Ikon, type NamaIkon } from "./Ikon.tsx";
import { NavBawah } from "./NavBawah.tsx";
import { NavCatatan } from "./NavCatatan.tsx";
import { NavUang } from "./NavUang.tsx";
import { TimerIstirahat } from "./TimerIstirahat.tsx";

/** Bagian aplikasi dari alamatnya: launcher ("/"), Money ("/uang..."), selain itu Gym. */
export function bagianApp(path: string): "home" | "money" | "notes" | "tasks" | "gym" {
  // Settings berlaku untuk semua aplikasi, jadi tampil seperti layar utama (tanpa menu bawah)
  if (path === "/" || path === "/pengaturan" || path.startsWith("/pengaturan/")) return "home";
  if (path === "/uang" || path.startsWith("/uang/")) return "money";
  if (path === "/catatan" || path.startsWith("/catatan/")) return "notes";
  if (path === "/tugas" || path.startsWith("/tugas/")) return "tasks";
  return "gym";
}

/** Judul di kiri header + tombol pindah aplikasi. */
export function HeaderKiri() {
  const bagian = bagianApp(usePathname());
  const judul: { ikon: NamaIkon; teks: string } =
    bagian === "money" ? { ikon: "dompet", teks: "Money" } : bagian === "notes" ? { ikon: "catatan", teks: "Notes" } : bagian === "tasks" ? { ikon: "tugas", teks: "Tasks" } : bagian === "gym" ? { ikon: "gym", teks: "Gym" } : { ikon: "rumah", teks: "Daily Tracker" };
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-emerald-400/10 text-emerald-300 ring-1 ring-emerald-300/15">
        <Ikon nama={judul.ikon} className="h-[18px] w-[18px]" />
      </span>
      <span className="text-[15px] font-semibold tracking-tight">{judul.teks}</span>
      {bagian !== "home" && (
        <Link
          href="/"
          className="ml-0.5 flex items-center gap-1.5 rounded-full border border-white/10 px-2.5 py-1 text-xs text-slate-400 hover:text-slate-200"
          aria-label="Switch app"
        >
          <Ikon nama="tukar" className="h-3.5 w-3.5" />
          Apps
        </Link>
      )}
    </div>
  );
}

/** Ikon pengaturan, ada di semua bagian aplikasi. */
export function GearGym() {
  return (
    <Link href="/pengaturan" aria-label="Settings" className="rounded-full p-2 text-slate-400 hover:text-slate-100 active:bg-white/10">
      <Ikon nama="pengaturan" className="h-[22px] w-[22px]" />
    </Link>
  );
}

/** Menu bawah dan timer istirahat sesuai bagian aplikasi. */
export function MenuBawah() {
  const bagian = bagianApp(usePathname());
  if (bagian === "home" || bagian === "tasks") return null;
  if (bagian === "money") return <NavUang />;
  if (bagian === "notes") return <NavCatatan />;
  return (
    <>
      <TimerIstirahat />
      <NavBawah />
    </>
  );
}
