"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Ikon, type NamaIkon } from "./Ikon.tsx";

const TAB: { href: string; label: string; icon: NamaIkon }[] = [
  { href: "/uang/harian", label: "Daily", icon: "struk" },
  { href: "/uang/income", label: "Income", icon: "pemasukan" },
  { href: "/uang/budget", label: "Budget", icon: "budget" },
  { href: "/uang/goals", label: "Goals", icon: "goals" },
  { href: "/uang/rekening", label: "Accounts", icon: "rekening" },
  { href: "/uang", label: "Overview", icon: "ringkasan" },
];

export function NavUang() {
  const path = usePathname();
  const aktif = (href: string) => (href === "/uang" ? path === "/uang" : path.startsWith(href));
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-white/[0.07] bg-[#0a0d12]/85 pb-[max(0.25rem,env(safe-area-inset-bottom))] backdrop-blur-xl">
      <div className="mx-auto grid max-w-md grid-cols-6">
        {TAB.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            data-aktif={aktif(t.href)}
            className={`nav-item flex flex-col items-center gap-1 pb-2 pt-3 text-[10.5px] font-medium tracking-wide ${aktif(t.href) ? "text-emerald-300" : "text-slate-500"}`}
          >
            <Ikon nama={t.icon} className="h-[21px] w-[21px]" />
            {t.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
