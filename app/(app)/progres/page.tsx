import Link from "next/link";
import { requireOwner } from "@/lib/auth.ts";
import { geserBulan } from "@/lib/finance/hitung.ts";
import { daftarKardioBebas } from "@/lib/kardio/db.ts";
import { fmtKg, tglSingkat, todayWIB } from "@/lib/time.ts";
import { exercisesWithData, getProgress, sesiSelesaiRentang, tanggalSesiPertama } from "@/lib/workout/history.ts";
import { bulanValid, jumlahHari, susunKalender } from "@/lib/workout/kalender.ts";
import { GrafikGaris } from "../_components/GrafikGaris.tsx";
import { KalenderLatihan } from "./KalenderLatihan.tsx";
import { TabProgres } from "./TabProgres.tsx";

export default async function ProgresPage({ searchParams }: { searchParams: Promise<{ g?: string; bulan?: string }> }) {
  await requireOwner();
  const { g, bulan: bulanDiminta } = await searchParams;

  // Bulan yang ditampilkan di kalender: tidak bisa melewati bulan ini atau mundur sebelum latihan pertama
  const today = todayWIB();
  const bulanIni = today.slice(0, 7);
  const bulanPertama = (await tanggalSesiPertama())?.slice(0, 7) ?? bulanIni;
  const bulan = bulanValid(bulanDiminta) && bulanDiminta <= bulanIni && bulanDiminta >= bulanPertama ? bulanDiminta : bulanIni;
  const awal = `${bulan}-01`;
  const akhir = `${bulan}-${jumlahHari(bulan)}`;
  const [sesiBulan, kardioBulan] = await Promise.all([sesiSelesaiRentang(awal, akhir), daftarKardioBebas(awal, akhir)]);
  const kalender = susunKalender(bulan, { sesi: sesiBulan, kardio: kardioBulan.map((k) => k.tanggal), today });

  const list = await exercisesWithData();
  const selectedId = list.find((e) => String(e.id) === g)?.id ?? list[0]?.id;
  const selected = list.find((e) => e.id === selectedId);
  const progress = selectedId ? await getProgress(selectedId) : null;
  const alamat = (bulanTujuan: string) => `/progres?bulan=${bulanTujuan}${g && selectedId ? `&g=${selectedId}` : ""}`;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Progress</h1>
      <TabProgres aktif="gerakan" />

      <KalenderLatihan kalender={kalender} sebelum={bulan > bulanPertama ? alamat(geserBulan(bulan, -1)) : null} sesudah={bulan < bulanIni ? alamat(geserBulan(bulan, 1)) : null} />

      {!selected || !progress ? (
        <div className="rounded-2xl border border-white/5 bg-white/[0.04] p-5 text-center text-sm text-slate-400">
          No data yet. Log a few workouts and the weight and estimated 1RM charts show up here.
        </div>
      ) : (
        <>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {list.map((e) => (
              <Link
                key={e.id}
                href={`/progres?g=${e.id}&bulan=${bulan}`}
                scroll={false}
                className={`shrink-0 rounded-full px-3.5 py-2 text-sm ${e.id === selected.id ? "bg-emerald-500 font-semibold text-emerald-950" : "bg-white/10"}`}
              >
                {e.name}
              </Link>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Kotak
              judul="Best estimated 1RM"
              nilai={progress.bestE1rm ? `${fmtKg(progress.bestE1rm.value)} kg` : "-"}
              catatan={progress.bestE1rm ? `${fmtKg(progress.bestE1rm.weightKg)} × ${progress.bestE1rm.reps} · ${tglSingkat(progress.bestE1rm.date)}` : ""}
            />
            <Kotak
              judul="Heaviest weight"
              nilai={progress.heaviest ? `${fmtKg(progress.heaviest.weightKg)} kg` : "-"}
              catatan={progress.heaviest ? `× ${progress.heaviest.reps} · ${tglSingkat(progress.heaviest.date)}` : ""}
            />
          </div>

          <Kartu judul="Best weight per session">
            <GrafikGaris titik={progress.points.map((p) => ({ label: tglSingkat(p.date), value: p.bestWeightKg }))} />
          </Kartu>

          <Kartu judul="Estimated 1RM per session">
            <GrafikGaris warna="#38bdf8" titik={progress.points.map((p) => ({ label: tglSingkat(p.date), value: p.e1rm }))} />
          </Kartu>

          <details className="rounded-2xl border border-white/5 bg-white/[0.04] p-4 text-sm">
            <summary className="cursor-pointer font-medium text-slate-300">What is estimated 1RM?</summary>
            <p className="mt-2 leading-relaxed text-slate-300">
              1RM is the most you could lift <b>once</b>. This isn’t a real test; it’s estimated from your best set each session with the Epley formula: <b>weight × (1 + reps ÷ 30)</b>. Example: 18 kg × 12 = 18 × (1 + 12/30) = 25.2 kg.
            </p>
            <p className="mt-2 leading-relaxed text-slate-400">
              It lets you compare strength across sessions even with different reps (say 60 kg × 8 vs 55 kg × 12), and detects PRs. Line going up means you’re getting stronger. The higher the reps, the rougher the estimate.
            </p>
          </details>
          <p className="px-1 text-xs text-slate-500">{progress.points.length} sessions logged.</p>
        </>
      )}
    </div>
  );
}

function Kartu({ judul, children }: { judul: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <p className="mb-2 text-sm font-medium text-slate-300">{judul}</p>
      {children}
    </div>
  );
}

function Kotak({ judul, nilai, catatan }: { judul: string; nilai: string; catatan: string }) {
  return (
    <div className="rounded-2xl border border-white/5 bg-white/[0.04] p-3">
      <p className="text-xs text-slate-400">{judul}</p>
      <p className="mt-1 text-xl font-semibold">{nilai}</p>
      <p className="text-xs text-slate-500">{catatan}</p>
    </div>
  );
}
