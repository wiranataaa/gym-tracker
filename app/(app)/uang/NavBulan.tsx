import Link from "next/link";
import { geserBulan } from "@/lib/finance/hitung.ts";
import { labelBulan } from "./util.ts";

export function NavBulan({ dasar, bulan, bulanIni }: { dasar: string; bulan: string; bulanIni: string }) {
  const berjalan = bulan === bulanIni;
  return (
    <div className="flex items-center gap-1 text-sm">
      <Link href={`${dasar}?m=${geserBulan(bulan, -1)}`} className="rounded-lg bg-white/10 px-3 py-2" aria-label="Previous month">
        ‹
      </Link>
      <span className="min-w-28 text-center">{berjalan ? "This month" : labelBulan(bulan)}</span>
      {berjalan ? (
        <span className="rounded-lg px-3 py-2 text-slate-600">›</span>
      ) : (
        <Link href={`${dasar}?m=${geserBulan(bulan, 1)}`} className="rounded-lg bg-white/10 px-3 py-2" aria-label="Next month">
          ›
        </Link>
      )}
    </div>
  );
}
