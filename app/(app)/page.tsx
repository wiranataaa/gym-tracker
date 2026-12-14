import Link from "next/link";
import { requireOwner } from "@/lib/auth.ts";

export const dynamic = "force-dynamic";

const APPS = [
  { href: "/gym", ikon: "🏋️", nama: "GYM TRACKER", ket: "Workouts, nutrition, progress, body", warna: "from-emerald-500/20 to-emerald-500/5 ring-emerald-400/30" },
  { href: "/uang", ikon: "💰", nama: "MONEY TRACKER", ket: "Spending, goals, accounts", warna: "from-sky-500/20 to-sky-500/5 ring-sky-400/30" },
] as const;

export default async function HomePage() {
  await requireOwner();
  return (
    <div className="space-y-4 pt-2">
      <p className="px-1 text-slate-400">Pick one</p>
      {APPS.map((a) => (
        <Link key={a.href} href={a.href} className={`block rounded-3xl bg-gradient-to-br p-6 ring-1 active:scale-[0.99] ${a.warna}`}>
          <span className="text-5xl">{a.ikon}</span>
          <span className="mt-4 block text-xl font-bold tracking-wide">{a.nama}</span>
          <span className="mt-1 block text-sm text-slate-300">{a.ket}</span>
        </Link>
      ))}
    </div>
  );
}
