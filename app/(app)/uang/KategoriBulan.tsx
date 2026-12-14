import { fmtRp } from "@/lib/finance/uang.ts";

export type KategoriView = {
  id: number | null;
  label: string;
  jumlah: number;
  persen: number;
  /** budget bulan ini kalau pos punya (hanya untuk keterangan) */
  budget: number | null;
  status: "aman" | "hampir" | "lewat" | null;
};

const WARNA = { aman: "bg-sky-400", hampir: "bg-amber-400", lewat: "bg-red-400" } as const;

/** Ke mana uang bulan ini pergi. Hanya tampilan; budget diatur di tab Budget. */
export function KategoriBulan({ items }: { items: KategoriView[] }) {
  return (
    <div className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      {items.length === 0 && <p className="text-sm text-slate-400">No spending this month yet.</p>}
      {items.map((k) => (
        <div key={`${k.id}`}>
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="min-w-0 truncate">{k.label}</span>
            <span className="shrink-0">
              <b>{fmtRp(k.jumlah)}</b>
              <span className="text-slate-500"> · {k.persen}%</span>
            </span>
          </div>
          <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-white/10">
            <div className={`h-full rounded-full ${k.status ? WARNA[k.status] : "bg-sky-400"}`} style={{ width: `${Math.max(2, k.persen)}%` }} />
          </div>
          {k.budget != null && <p className="mt-1 text-xs text-slate-500">{Math.round((k.jumlah / k.budget) * 100)}% of its {fmtRp(k.budget)} budget</p>}
        </div>
      ))}
    </div>
  );
}
