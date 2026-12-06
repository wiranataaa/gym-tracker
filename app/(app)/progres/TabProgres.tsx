import Link from "next/link";

/** Tab di halaman Progress: grafik per gerakan, atau laporan mingguan. */
export function TabProgres({ aktif }: { aktif: "gerakan" | "laporan" }) {
  const tab = [
    { kunci: "gerakan", href: "/progres", label: "📈 Exercises" },
    { kunci: "laporan", href: "/laporan", label: "📊 Weekly reports" },
  ] as const;
  return (
    <div className="grid grid-cols-2 gap-1 rounded-xl bg-white/5 p-1 text-sm">
      {tab.map((t) => (
        <Link key={t.kunci} href={t.href} aria-current={aktif === t.kunci ? "page" : undefined} className={`rounded-lg py-2 text-center ${aktif === t.kunci ? "bg-white/15 font-medium" : "text-slate-400"}`}>
          {t.label}
        </Link>
      ))}
    </div>
  );
}
