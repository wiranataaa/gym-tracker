import Link from "next/link";
import type { SisaTabung } from "@/lib/finance/budget.ts";
import { fmtRp } from "@/lib/finance/uang.ts";

/** Kartu di atas Budget: total yang dibudget bulan itu dan sisa yang bisa ditabung. Angka dari kode. */
export function RingkasanBudget({ s, perkiraanGaji, rencanaGoal }: { s: SisaTabung; perkiraanGaji: number; rencanaGoal: number }) {
  const adaPemasukan = s.pemasukan > 0;
  const kurang = s.sisa < 0;
  return (
    <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <div>
        <p className="text-xs text-slate-400">Total budgeted this month</p>
        <p className="text-3xl font-semibold">{fmtRp(s.dibudget)}</p>
      </div>

      {!adaPemasukan ? (
        <p className="border-t border-white/5 pt-3 text-sm text-slate-400">
          Add this month’s income to see what you can save.{" "}
          <Link href="/uang/income" className="text-emerald-300 underline">
            Go to Income
          </Link>
        </p>
      ) : (
        <div className="border-t border-white/5 pt-3">
          <p className="text-xs text-slate-400">{kurang ? "Over your income by" : "Left for savings"}</p>
          <p className={`text-2xl font-semibold ${kurang ? "text-red-300" : "text-emerald-300"}`}>{fmtRp(Math.abs(s.sisa))}</p>
          <div className="mt-1.5 space-y-0.5 text-xs text-slate-400">
            <p>
              {fmtRp(s.pemasukan)} income{perkiraanGaji > 0 ? " (includes salary not received yet)" : ""}
            </p>
            <p>− {fmtRp(s.dibudget)} budgeted</p>
            {s.diLuarBudget > 0 && <p>− {fmtRp(s.diLuarBudget)} spent outside the budget</p>}
            {s.kelebihan > 0 && <p>− {fmtRp(s.kelebihan)} spent over budget</p>}
          </div>
          {!kurang && rencanaGoal > 0 && (
            <p className="mt-2 text-xs text-slate-300">
              Goals already take {fmtRp(rencanaGoal)} of it{s.sisa >= rencanaGoal ? `, so ${fmtRp(s.sisa - rencanaGoal)} is still free.` : `, which is ${fmtRp(rencanaGoal - s.sisa)} more than what’s left.`}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
