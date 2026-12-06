/**
 * Meter capaian terhadap target. Isi = warna seri, lintasan = warna yang sama tapi pudar.
 * Kalau lewat target, skala melebar sampai nilainya dan garis tipis menandai titik target.
 */
export function Meter({ label, nilai, persen, warna, catatan }: { label: string; nilai: string; persen: number; warna: string; catatan?: string }) {
  const skala = Math.max(100, persen);
  const isi = (Math.max(0, persen) / skala) * 100;
  const titikTarget = (100 / skala) * 100;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-slate-300">{label}</span>
        <span>
          <b className="font-semibold text-slate-100">{nilai}</b> <span className="text-xs text-slate-400">{persen}%</span>
        </span>
      </div>
      <div className="relative mt-1.5 h-2 rounded-full" style={{ backgroundColor: `${warna}33` }} role="img" aria-label={`${label}: ${nilai}, ${persen}% of target`}>
        <div className="h-full rounded-full" style={{ width: `${isi}%`, backgroundColor: warna }} />
        {persen > 100 && <div className="absolute -top-1 h-4 w-0.5 rounded-full bg-slate-200" style={{ left: `calc(${titikTarget}% - 1px)` }} title="Target" />}
      </div>
      {catatan && <p className="mt-1 text-xs text-slate-500">{catatan}</p>}
    </div>
  );
}
