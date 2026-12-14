import Link from "next/link";
import { geserBulan } from "@/lib/finance/hitung.ts";
import { labelBulan } from "./util.ts";

export function NavBulan({ dasar, bulan, bulanIni, bulanMaks, mulai = 1 }: { dasar: string; bulan: string; bulanIni: string; bulanMaks?: string; mulai?: number }) {
  const berjalan = bulan === bulanIni;
  const bisaMaju = bulan < (bulanMaks ?? bulanIni);
  return (
    <div className="flex items-center gap-1 text-sm">
      <Link href={`${dasar}?m=${geserBulan(bulan, -1)}`} className="rounded-lg bg-white/10 px-3 py-2" aria-label="Previous month">
        ‹
      </Link>
      <span className="min-w-28 text-center">{berjalan ? "This month" : labelBulan(bulan, mulai)}</span>
      {!bisaMaju ? (
        <span className="rounded-lg px-3 py-2 text-slate-600">›</span>
      ) : (
        <Link href={`${dasar}?m=${geserBulan(bulan, 1)}`} className="rounded-lg bg-white/10 px-3 py-2" aria-label="Next month">
          ›
        </Link>
      )}
    </div>
  );
}
