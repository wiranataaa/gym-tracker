"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TAB = [
  { href: "/uang/harian", label: "Daily", icon: "🧾" },
  { href: "/uang/income", label: "Income", icon: "💵" },
  { href: "/uang/budget", label: "Budget", icon: "📊" },
  { href: "/uang/goals", label: "Goals", icon: "🎯" },
  { href: "/uang/rekening", label: "Accounts", icon: "🏦" },
  { href: "/uang", label: "Overview", icon: "📈" },
];

export function NavUang() {
  const path = usePathname();
  const aktif = (href: string) => (href === "/uang" ? path === "/uang" : path.startsWith(href));
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-white/10 bg-[#0b0f14]/95 pb-[max(0.25rem,env(safe-area-inset-bottom))] backdrop-blur">
      <div className="mx-auto grid max-w-md grid-cols-6">
        {TAB.map((t) => (
          <Link key={t.href} href={t.href} className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] ${aktif(t.href) ? "text-emerald-300" : "text-slate-400"}`}>
            <span className="text-xl leading-none">{t.icon}</span>
            {t.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
