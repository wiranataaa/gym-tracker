import Link from "next/link";
import { requireOwner } from "@/lib/auth.ts";
import { Ikon, type NamaIkon } from "./_components/Ikon.tsx";

export const dynamic = "force-dynamic";

const APPS: { href: string; ikon: NamaIkon; nama: string; ket: string }[] = [
  { href: "/gym", ikon: "gym", nama: "Gym", ket: "Workouts, nutrition, progress, body" },
  { href: "/uang", ikon: "dompet", nama: "Money", ket: "Spending, goals, accounts" },
  { href: "/catatan", ikon: "catatan", nama: "Notes", ket: "Notes, journal, reminders" },
  { href: "/tugas", ikon: "tugas", nama: "Tasks", ket: "To-do list with exact-time reminders" },
];

export default async function HomePage() {
  await requireOwner();
  return (
    <div className="space-y-3 pt-2">
      <p className="px-1 pb-1 text-sm text-slate-500">Choose where to go</p>
      {APPS.map((a) => (
        <Link
          key={a.href}
          href={a.href}
          className="group flex items-center gap-4 rounded-3xl border border-white/[0.07] bg-white/[0.04] p-5 transition-colors hover:border-emerald-300/25"
        >
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-400/10 text-emerald-300 ring-1 ring-emerald-300/15 transition-transform duration-300 group-hover:scale-105">
            <Ikon nama={a.ikon} className="h-7 w-7" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-semibold tracking-tight">{a.nama}</span>
            <span className="mt-0.5 block text-sm text-slate-400">{a.ket}</span>
          </span>
          <span className="text-slate-600 transition-transform duration-300 group-hover:translate-x-0.5" aria-hidden="true">
            ›
          </span>
        </Link>
      ))}
    </div>
  );
}
