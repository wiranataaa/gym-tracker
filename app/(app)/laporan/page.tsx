import Link from "next/link";
import { requireOwner } from "@/lib/auth.ts";
import { addDays, tglSingkat } from "@/lib/time.ts";
import { ambilLaporanMinggu, daftarLaporan } from "@/lib/visual/laporan.ts";
import { IsiLaporan, Kartu } from "./IsiLaporan.tsx";
import { TabProgres } from "../progres/TabProgres.tsx";

export const dynamic = "force-dynamic";

export default async function LaporanPage({ searchParams }: { searchParams: Promise<{ w?: string }> }) {
  await requireOwner();
  const { w } = await searchParams;
  const minggu = await daftarLaporan();
  const pilih = minggu.find((m) => m === w) ?? minggu[0];
  const lap = pilih ? await ambilLaporanMinggu(pilih) : null;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Progress</h1>
      <TabProgres aktif="laporan" />

      {!lap ? (
        <Kartu>
          <p className="text-sm text-slate-400">No weekly report yet. The bot sends one every Sunday evening, and it shows up here too.</p>
        </Kartu>
      ) : (
        <>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {minggu.map((m) => (
              <Link key={m} href={`/laporan?w=${m}`} className={`shrink-0 rounded-full px-3.5 py-2 text-sm ${m === lap.mingguSelesai ? "bg-emerald-500 font-semibold text-emerald-950" : "bg-white/10"}`}>
                Week of {tglSingkat(addDays(m, -6))}
              </Link>
            ))}
          </div>
          <IsiLaporan lap={lap} />
        </>
      )}
    </div>
  );
}
