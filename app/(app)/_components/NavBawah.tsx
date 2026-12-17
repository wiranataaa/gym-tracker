"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Ikon, type NamaIkon } from "./Ikon.tsx";

const TAB: { href: string; label: string; icon: NamaIkon }[] = [
  { href: "/gym", label: "Today", icon: "gym" },
  { href: "/riwayat", label: "History", icon: "riwayat" },
  { href: "/nutrisi", label: "Nutrition", icon: "makan" },
  { href: "/progres", label: "Progress", icon: "progres" },
  { href: "/badan", label: "Body", icon: "badan" },
];

export function NavBawah() {
  const path = usePathname();
  const aktif = (href: string) => (href === "/gym" ? path === "/gym" : path.startsWith(href) || (href === "/progres" && path.startsWith("/laporan")));

  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-white/[0.07] bg-[#0a0d12]/85 pb-[max(0.25rem,env(safe-area-inset-bottom))] backdrop-blur-xl">
      <div className="mx-auto grid max-w-md grid-cols-5">
        {TAB.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            data-aktif={aktif(t.href)}
            className={`nav-item flex flex-col items-center gap-1 pb-2 pt-3 text-[11px] font-medium tracking-wide ${aktif(t.href) ? "text-emerald-300" : "text-slate-500"}`}
          >
            <Ikon nama={t.icon} />
            {t.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
