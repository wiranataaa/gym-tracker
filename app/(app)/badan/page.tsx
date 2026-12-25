import Link from "next/link";
import { requireOwner } from "@/lib/auth.ts";
import { getTargets, isStandar, LABEL_KONDISI, listMeasurements } from "@/lib/body/db.ts";
import { dailyValues, movingAverage7, outlook, weeklyRate } from "@/lib/body/trend.ts";
import { listFoto, urlFoto } from "@/lib/foto/db.ts";
import { bandingkan, hariSejakFoto, kelompokkan, SUDUT, type Sudut } from "@/lib/foto/hitung.ts";
import { laporanTerakhir } from "@/lib/report/mingguan.ts";
import { posisiRecomp, RENTANG_RECOMP_KG } from "@/lib/program/fase.ts";
import { getSettings } from "@/lib/workout/db.ts";
import { fmtKg, tglLengkap, tglSingkat, todayWIB } from "@/lib/time.ts";
import { BarisTimbangan } from "./BarisTimbangan.tsx";
import { FormTimbang } from "./FormTimbang.tsx";
import { GrafikBerat } from "./GrafikBerat.tsx";
import { KartuFoto, type BandingView, type GrupView } from "./KartuFoto.tsx";
import { KartuTanita } from "./KartuTanita.tsx";

const SUMBER: Record<string, string> = { manual: "app", telegram: "Telegram", foto_tanita: "Tanita photo" };

// Server action "baca foto Tanita" jalan di route ini: kasih waktu cukup buat panggilan AI
export const maxDuration = 60;

export default async function BadanPage() {
  await requireOwner();
  const today = todayWIB();
  const [list, t, laporan, fotoBaris, settings] = await Promise.all([listMeasurements(), getTargets(), laporanTerakhir(), listFoto(), getSettings()]);
  const recomp = settings.fase === "recomp";
  const fotoGrup = kelompokkan(fotoBaris);
  const fotoUrl = await urlFoto(fotoBaris.map((f) => f.path));
  const beratTeks = (kg: number | null) => (kg == null ? null : `${fmtKg(kg)} kg`);
  const grupView: GrupView[] = fotoGrup.map((g) => ({
    tanggal: g.tanggal,
    tglTeks: tglSingkat(g.tanggal),
    beratTeks: beratTeks(g.beratKg),
    foto: Object.fromEntries(Object.entries(g.foto).map(([s, f]) => [s, { id: f.id, url: fotoUrl.get(f.path) ?? "" }])),
  }));
  const bandingView = Object.fromEntries(
    SUDUT.map(({ nilai }) => {
      const b = bandingkan(fotoGrup, nilai);
      if (!b) return [nilai, null];
      const berat = b.selisihKg == null ? "" : `, weight ${b.selisihKg >= 0 ? "+" : ""}${fmtKg(b.selisihKg)} kg`;
      return [
        nilai,
        {
          awal: { tglTeks: tglSingkat(b.awal.tanggal), url: fotoUrl.get(b.awal.path) ?? "", beratTeks: beratTeks(b.awal.beratKg) },
          terbaru: { tglTeks: tglSingkat(b.terbaru.tanggal), url: fotoUrl.get(b.terbaru.path) ?? "", beratTeks: beratTeks(b.terbaru.beratKg) },
          ringkas: `${b.hari} days apart${berat}. Compare your shape, not just the scale.`,
        } satisfies BandingView,
      ];
    }),
  ) as Record<Sudut, BandingView | null>;
  const sudahHariIni = (fotoGrup[0]?.tanggal === today ? Object.keys(fotoGrup[0].foto) : []) as Sudut[];

  const harian = dailyValues(list.map((m) => ({ date: m.date, weightKg: m.weightKg })));
  const rata7 = movingAverage7(harian);
  const rate = weeklyRate(harian, today);
  const o = outlook({ daily: harian, today, targetKg: t.targetKg, targetDate: t.lebaranDate });
  const terakhir = list[0];
  const komposisi = list.find((m) => m.bodyFatPct != null);
  // komposisi paling awal, buat perbandingan saat recomp
  const komposisiAwal = [...list].reverse().find((m) => m.bodyFatPct != null);

  const signed = (n: number) => `${n >= 0 ? "+" : ""}${fmtKg(n)}`;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Body</h1>

      <FormTimbang awal={terakhir?.weightKg ?? 71} />

      <KartuTanita hariIni={today} />

      <KartuFoto grup={grupView} banding={bandingView} sudahHariIni={sudahHariIni} hariSejak={hariSejakFoto(today, fotoGrup[0]?.tanggal ?? null)} />

      {terakhir && o && (
        <div className="grid grid-cols-3 gap-2 text-center">
          <Kotak judul="Latest" nilai={`${fmtKg(terakhir.weightKg)}`} catatan={`kg · ${tglSingkat(terakhir.date)}`} />
          <Kotak judul="7-day average" nilai={fmtKg(o.currentAvg)} catatan="kg" />
          <Kotak judul="Per week" nilai={rate == null ? "-" : signed(rate)} catatan="kg/week" />
        </div>
      )}

      {harian.length > 0 && (
        <div className="rounded-2xl border border-white/5 bg-white/[0.04] p-4">
          <p className="mb-2 text-sm font-medium text-slate-300">Weight chart</p>
          <GrafikBerat harian={harian} rata7={rata7} targetKg={t.targetKg} targetDate={t.lebaranDate} hariIni={today} />
        </div>
      )}

      {o && recomp && (
        <div className="rounded-2xl border border-white/5 bg-white/[0.04] p-4 text-sm">
          <p className="font-medium">Recomp: hold {fmtKg(t.targetKg)} ± {RENTANG_RECOMP_KG} kg until {tglLengkap(t.lebaranDate)}</p>
          <ul className="mt-2 space-y-1 text-slate-300">
            <li>
              7-day average {fmtKg(o.currentAvg)} kg:{" "}
              {{ pas: "in range", di_atas: "above the range, ease off the oily food", di_bawah: "below the range, eat a bit more" }[posisiRecomp(o.currentAvg, t.targetKg)]}
            </li>
            {rate != null && <li>Pace {signed(rate)} kg/week (aim for roughly 0, a slow drop is fine)</li>}
            {komposisi && komposisiAwal && komposisi !== komposisiAwal && (
              <li>
                Body fat {fmtKg(komposisiAwal.bodyFatPct!)}% → <b>{fmtKg(komposisi.bodyFatPct!)}%</b>
                {komposisi.visceralFat != null && komposisiAwal.visceralFat != null && (
                  <>
                    {" "}
                    · visceral {fmtKg(komposisiAwal.visceralFat)} → <b>{fmtKg(komposisi.visceralFat)}</b>
                  </>
                )}
              </li>
            )}
          </ul>
          <p className="mt-3 text-xs text-slate-500">
            In a recomp the scale barely moves; the win shows in body fat, your waist, and progress photos. Compare scale readings only when taken in the same condition. Next goal: {fmtKg(t.stretchKg)} kg after Eid.
          </p>
        </div>
      )}

      {o && !recomp && (
        <div className="rounded-2xl border border-white/5 bg-white/[0.04] p-4 text-sm">
          <p className="font-medium">Goal: {fmtKg(t.targetKg)} kg by {tglLengkap(t.lebaranDate)}</p>
          <ul className="mt-2 space-y-1 text-slate-300">
            <li>
              {o.daysLeft > 0 ? `${o.daysLeft} days left (±${Math.round(o.weeksLeft)} weeks)` : "The target date has passed"}
            </li>
            {o.neededPerWeek != null && <li>Needs ±{fmtKg(o.neededPerWeek)} kg/week gain from the current average</li>}
            {o.projectedKg != null ? (
              <li>
                If the current pace ({signed(rate ?? 0)} kg/week) holds, you’ll be about <b>{fmtKg(o.projectedKg)} kg</b> by then
              </li>
            ) : (
              <li className="text-slate-400">Need weigh-ins in two consecutive weeks to calculate pace and projection.</li>
            )}
          </ul>
          <p className="mt-3 text-xs text-slate-500">
            Ideal lean-bulk pace is ±0.3–0.4 kg/week. Next goal: {fmtKg(t.stretchKg)} kg after Eid. Ramadan starts around {tglLengkap(t.ramadanStart)}: focus on holding weight.
          </p>
        </div>
      )}

      {komposisi && (
        <div className="rounded-2xl border border-white/5 bg-white/[0.04] p-4">
          <p className="mb-3 text-sm font-medium text-slate-300">Body composition ({tglSingkat(komposisi.date)})</p>
          <div className="grid grid-cols-3 gap-2 text-center">
            <Kotak judul="Body fat" nilai={`${fmtKg(komposisi.bodyFatPct!)}%`} />
            <Kotak judul="Muscle" nilai={komposisi.muscleMassKg != null ? `${fmtKg(komposisi.muscleMassKg)} kg` : "-"} />
            <Kotak judul="Visceral" nilai={komposisi.visceralFat != null ? fmtKg(komposisi.visceralFat) : "-"} />
            <Kotak judul="Water" nilai={komposisi.bodyWaterPct != null ? `${fmtKg(komposisi.bodyWaterPct)}%` : "-"} />
            <Kotak judul="Bone" nilai={komposisi.boneMassKg != null ? `${fmtKg(komposisi.boneMassKg)} kg` : "-"} />
            <Kotak judul="BMR" nilai={komposisi.bmrKcal != null ? `${komposisi.bmrKcal}` : "-"} catatan="kcal" />
          </div>
          <p className="mt-3 text-xs text-slate-500">BIA scale results depend on hydration. Only compare readings taken in the same conditions (morning, fasted).</p>
        </div>
      )}

      {laporan && (
        <Link href={`/laporan?w=${laporan.week_end}`} className="flex items-center justify-between rounded-2xl border border-white/5 bg-white/[0.04] p-4 text-sm active:bg-white/10">
          <span className="font-medium text-slate-300">Latest weekly report ({tglSingkat(laporan.week_end)})</span>
          <span className="text-slate-400">Charts →</span>
        </Link>
      )}

      <div>
        <p className="mb-2 px-1 text-sm font-medium text-slate-300">Weigh-in history</p>
        {list.length === 0 ? (
          <p className="rounded-2xl border border-white/5 bg-white/[0.04] p-4 text-sm text-slate-400">No weigh-ins yet. Log your first one above.</p>
        ) : (
          <ul className="space-y-2">
            {list.slice(0, 20).map((m) => (
              <BarisTimbangan
                key={m.id}
                id={m.id}
                date={m.date}
                weightKg={m.weightKg}
                kondisi={LABEL_KONDISI[m.condition]}
                standar={isStandar(m.condition)}
                sumber={SUMBER[m.source] ?? m.source}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Kotak({ judul, nilai, catatan }: { judul: string; nilai: string; catatan?: string }) {
  return (
    <div className="rounded-xl bg-white/5 px-2 py-3">
      <p className="text-[11px] text-slate-400">{judul}</p>
      <p className="mt-0.5 text-lg font-semibold">{nilai}</p>
      {catatan && <p className="text-[11px] text-slate-500">{catatan}</p>}
    </div>
  );
}
