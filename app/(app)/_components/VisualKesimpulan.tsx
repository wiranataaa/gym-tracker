import { persenDari, type VisualKesimpulan as Data } from "@/lib/visual/hitung.ts";
import { fmtInt, fmtKg } from "@/lib/time.ts";
import { BatangBanding } from "./grafik/BatangBanding.tsx";
import { Meter } from "./grafik/Meter.tsx";
import { WARNA } from "./grafik/warna.ts";

const ARAH = {
  naik_beban: { ikon: "▲", warna: WARNA.naik },
  naik_rep: { ikon: "▲", warna: WARNA.naik },
  sama: { ikon: "＝", warna: WARNA.teksSekunder },
  turun: { ikon: "▼", warna: WARNA.turun },
  pertama: { ikon: "•", warna: WARNA.teksSekunder },
} as const;

/** Versi gambar dari angka yang dipakai kesimpulan AI (angkanya dari kode, bukan dari AI). */
export function VisualKesimpulan({ data }: { data: Data }) {
  const { gerakan, volume, nutrisi, tidur, suplemen, jamGym } = data;
  const pr = gerakan.filter((g) => g.pr).length;
  const tile = [
    { label: "Sets", nilai: data.totalSet != null ? String(data.totalSet) : "—" },
    { label: "Volume", nilai: data.totalVolumeKg != null ? `${fmtInt(data.totalVolumeKg)} kg` : "—" },
    { label: "PRs", nilai: String(pr) },
    { label: jamGym?.menit ? "Gym time" : "Energy", nilai: jamGym?.menit ? `${jamGym.menit} min` : data.energi ? `${data.energi}/5` : "—" },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-1.5 text-center">
        {tile.map((t) => (
          <div key={t.label} className="rounded-xl bg-black/20 px-1 py-2">
            <p className="text-base font-semibold leading-tight">{t.nilai}</p>
            <p className="text-[11px] text-slate-400">{t.label}</p>
          </div>
        ))}
      </div>

      {gerakan.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-400">Best set vs last time</p>
          <ul className="divide-y divide-white/5 rounded-xl bg-black/20">
            {gerakan.map((g) => {
              const a = ARAH[g.arah];
              return (
                <li key={g.nama} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate">
                      {g.pr && "PR · "}
                      {g.nama}
                    </span>
                    <span className="text-xs text-slate-400">
                      {g.bodyweight ? "Bodyweight" : `${fmtKg(g.kg)} kg`} × {g.reps}
                      {g.laluReps != null && ` · last ${g.bodyweight ? "BW" : `${fmtKg(g.laluKg ?? 0)} kg`} × ${g.laluReps}`}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs font-medium tabular-nums">
                    <span style={{ color: a.warna }} aria-hidden>
                      {a.ikon}{" "}
                    </span>
                    <span className="text-slate-200">{g.selisih}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {volume.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-400">Volume by muscle (kg × reps)</p>
          <BatangBanding baris={volume.map((v) => ({ label: v.otot, sekarang: v.kg, lalu: v.laluKg }))} satuan="kg" />
          {volume.some((v) => v.kg === 0) && <p className="mt-1.5 text-xs text-slate-500">Bodyweight sets count as 0 kg here.</p>}
        </div>
      )}

      {(nutrisi || tidur) && (
        <div className="space-y-3">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Fuel & recovery</p>
          {nutrisi && (
            <>
              <Meter label="Calories" nilai={`${fmtInt(nutrisi.kcal)} / ${fmtInt(nutrisi.targetKcal)} kcal`} persen={persenDari(nutrisi.kcal, nutrisi.targetKcal)} warna={WARNA.kalori} />
              <Meter label="Protein" nilai={`${fmtInt(nutrisi.proteinG)} / ${fmtInt(nutrisi.targetProteinG)} g`} persen={persenDari(nutrisi.proteinG, nutrisi.targetProteinG)} warna={WARNA.protein} />
            </>
          )}
          {tidur && (
            <Meter
              label="Sleep"
              nilai={`${tidur.teks} / ${tidur.targetJam}h`}
              persen={persenDari(tidur.jam, tidur.targetJam)}
              warna={WARNA.tidur}
              catatan={tidur.tidur && tidur.bangun ? `${tidur.tidur} → ${tidur.bangun}` : undefined}
            />
          )}
          {suplemen.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {suplemen.map((s) => (
                <span key={s.nama} className={`rounded-full px-2.5 py-1 text-xs ${s.diminum > 0 ? "bg-emerald-500/15 text-emerald-100" : "bg-white/5 text-slate-400"}`}>
                  {s.diminum > 0 ? "✓" : "✗"} {s.nama}
                  {s.diminum > 1 ? ` ×${s.diminum}` : ""}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
