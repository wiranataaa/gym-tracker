"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TAB = [
  { href: "/", label: "Today", icon: "🏋️" },
  { href: "/riwayat", label: "History", icon: "📋" },
  { href: "/nutrisi", label: "Nutrition", icon: "🍽️" },
  { href: "/progres", label: "Progress", icon: "📈" },
  { href: "/badan", label: "Body", icon: "⚖️" },
  { href: "/uang", label: "Money", icon: "💰" },
];

export function NavBawah() {
  const path = usePathname();
  const aktif = (href: string) => (href === "/" ? path === "/" : path.startsWith(href) || (href === "/progres" && path.startsWith("/laporan")));

  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-white/10 bg-[#0b0f14]/95 pb-[max(0.25rem,env(safe-area-inset-bottom))] backdrop-blur">
      <div className="mx-auto grid max-w-md grid-cols-6">
        {TAB.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            className={`flex flex-col items-center gap-0.5 py-2.5 text-xs ${aktif(t.href) ? "text-emerald-300" : "text-slate-400"}`}
          >
            <span className="text-xl leading-none">{t.icon}</span>
            {t.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
