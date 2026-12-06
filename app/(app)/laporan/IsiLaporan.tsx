import { fmtInt, fmtKg, tglLengkap, tglSingkat } from "@/lib/time.ts";
import { persenDari, progresTarget } from "@/lib/visual/hitung.ts";
import type { LaporanMinggu } from "@/lib/visual/laporan.ts";
import { KolomHarian } from "../_components/grafik/KolomHarian.tsx";
import { Meter } from "../_components/grafik/Meter.tsx";
import { WARNA } from "../_components/grafik/warna.ts";

/** Isi satu laporan mingguan dalam bentuk kartu dan grafik. */
export function IsiLaporan({ lap }: { lap: LaporanMinggu }) {
  const { data: d, hari } = lap;
  const berat = d.berat.rataSekarang ?? lap.beratTerakhir?.kg ?? null;
  const tile = [
    { label: "Sessions", nilai: `${d.sesi.selesai}/${d.sesi.target}` },
    { label: "Consistency", nilai: `${d.sesi.skor}%` },
    { label: "Streak", nilai: `${d.sesi.streak} wk` },
    { label: "PRs", nilai: String(d.pr.length) },
  ];
  const n = d.nutrisi;

  return (
    <div className="space-y-4">
      <p className="px-1 text-sm text-slate-400">
        {tglSingkat(d.mingguMulai)} – {tglLengkap(d.mingguSelesai)}
      </p>

      <div className="grid grid-cols-4 gap-2 text-center">
        {tile.map((t) => (
          <div key={t.label} className="rounded-2xl border border-white/5 bg-white/[0.04] px-1 py-3">
            <p className="text-xl font-semibold leading-tight">{t.nilai}</p>
            <p className="text-[11px] text-slate-400">{t.label}</p>
          </div>
        ))}
      </div>

      <Kartu judul="🏋️ Training days">
        <div className="flex justify-between gap-1">
          {hari.map((h) => (
            <div key={h.tanggal} className="flex flex-1 flex-col items-center gap-1.5">
              <span className={`flex h-9 w-9 items-center justify-center rounded-full text-sm ${h.latihan ? "bg-emerald-500 font-bold text-emerald-950" : "bg-white/5 text-slate-600"}`}>{h.latihan ? "✓" : ""}</span>
              <span className="text-[11px] text-slate-400">{h.label}</span>
            </div>
          ))}
        </div>
        {d.sesi.singkat > 0 && <p className="mt-2 text-xs text-slate-500">{d.sesi.singkat} short-version sessions (still counted).</p>}
      </Kartu>

      <Kartu judul="🔥 Calories per day">
        <KolomHarian judul="Calories per day" kolom={hari.map((h) => ({ label: h.label, nilai: h.kcal, keterangan: h.latihan ? "training day" : undefined }))} target={n.targetKcal} satuan="kcal" warna={WARNA.kalori} />
        <p className="mt-1 text-xs text-slate-400">
          {n.rataKcal != null ? `Average ${fmtInt(n.rataKcal)} kcal on ${n.hariTercatat} logged days (${persenDari(n.rataKcal, n.targetKcal)}% of target).` : "No meals logged this week."} Empty circle = nothing logged.
        </p>
      </Kartu>

      <Kartu judul="🥩 Protein per day">
        <KolomHarian judul="Protein per day" kolom={hari.map((h) => ({ label: h.label, nilai: h.proteinG }))} target={n.targetProtein} satuan="g" warna={WARNA.protein} />
        <p className="mt-1 text-xs text-slate-400">
          {n.rataProtein != null ? `Average ${n.rataProtein} g · target hit on ${n.hariProteinTercapai} of ${n.hariTercatat} days.` : "No meals logged this week."}
        </p>
      </Kartu>

      <Kartu judul="⚖️ Weight vs goal">
        {berat != null && lap.beratAwal ? (
          <Meter
            label={`Progress to ${fmtKg(d.berat.targetKg)} kg`}
            nilai={`${fmtKg(berat)} kg`}
            persen={progresTarget(lap.beratAwal.kg, berat, d.berat.targetKg)}
            warna={WARNA.sekarang}
            catatan={`Started at ${fmtKg(lap.beratAwal.kg)} kg (${tglSingkat(lap.beratAwal.tanggal)}), ${progresTarget(lap.beratAwal.kg, berat, d.berat.targetKg)}% of the way. ${d.berat.rataSekarang != null ? "7-day average" : `Last weigh-in (${tglSingkat(lap.beratTerakhir!.tanggal)})`}: ${fmtKg(berat)} kg.`}
          />
        ) : (
          <p className="text-sm text-slate-400">No weigh-ins yet.</p>
        )}
        <ul className="mt-3 space-y-1 text-sm text-slate-300">
          {d.berat.rataMingguLalu != null && d.berat.rataSekarang != null && (
            <li>
              Vs last week: {fmtKg(d.berat.rataMingguLalu)} → {fmtKg(d.berat.rataSekarang)} kg
            </li>
          )}
          {d.berat.hariLagi != null && d.berat.hariLagi > 0 && (
            <li>
              {d.berat.hariLagi} days to {tglLengkap(d.berat.targetTanggal)}
              {d.berat.butuhPerMinggu != null ? ` · needs about ${fmtKg(d.berat.butuhPerMinggu)} kg/week` : ""}
            </li>
          )}
          {d.berat.proyeksiKg != null && <li>At this pace: about {fmtKg(d.berat.proyeksiKg)} kg by then</li>}
        </ul>
      </Kartu>

      <Kartu judul={`🏆 PRs (${d.pr.length})`}>
        {d.pr.length === 0 ? (
          <p className="text-sm text-slate-400">No PRs this week.</p>
        ) : (
          <ul className="divide-y divide-white/5">
            {[...d.pr]
              .sort((a, b) => b.e1rm - a.e1rm)
              .map((p) => (
                <li key={p.nama} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0 truncate">{p.nama}</span>
                  <span className="shrink-0 text-right text-xs text-slate-400">
                    {fmtKg(p.kg)} kg × {p.reps} · <span className="text-slate-200">1RM ≈ {fmtKg(p.e1rm)} kg</span>
                  </span>
                </li>
              ))}
          </ul>
        )}
        {d.stagnan.length > 0 && <p className="mt-2 text-sm text-amber-100">😴 Stalled: {d.stagnan.join(", ")}</p>}
      </Kartu>

      <Kartu judul="🔧 Next week’s calories">
        <p className="text-lg font-semibold">
          {d.kalori.berubah ? (
            <>
              {fmtInt(d.kalori.sebelum)} → {fmtInt(d.kalori.kcalBaru)} kcal
            </>
          ) : (
            <>Stays at {fmtInt(d.kalori.kcalBaru)} kcal</>
          )}
        </p>
        <p className="mt-1 text-sm text-slate-400">{d.kalori.alasan}</p>
      </Kartu>

      {(d.deload.aktif || d.deload.perlu) && (
        <Kartu judul="🔋 Deload">
          <p className="text-sm text-slate-300">{d.deload.aktif ? "Deload week in progress." : d.deload.alasan.join(" ")}</p>
        </Kartu>
      )}

      <details className="rounded-2xl border border-white/5 bg-white/[0.04] p-4">
        <summary className="cursor-pointer text-sm font-medium text-slate-300">📝 Full report text (as sent on Telegram)</summary>
        <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">{lap.teks}</p>
      </details>
      <p className="px-1 text-xs text-slate-500">Daily bars use your current logs for that week, so they can differ slightly from the averages saved when the report was sent.</p>
    </div>
  );
}

export function Kartu({ judul, children }: { judul?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      {judul && <p className="mb-3 font-medium">{judul}</p>}
      {children}
    </section>
  );
}
