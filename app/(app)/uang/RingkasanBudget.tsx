import Link from "next/link";
import type { SisaTabung } from "@/lib/finance/budget.ts";
import { fmtRp } from "@/lib/finance/uang.ts";

/** Kartu di atas Budget: total yang dibudget, sisa yang bisa ditabung, dan ke mana sisa itu pergi. Angka dari kode. */
export function RingkasanBudget({ s, perkiraanGaji }: { s: SisaTabung; perkiraanGaji: number }) {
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
          <p className="text-xs text-slate-400">{kurang ? "Short by" : "Left for savings"}</p>
          <p className={`text-2xl font-semibold ${kurang ? "text-red-300" : "text-emerald-300"}`}>{fmtRp(Math.abs(s.sisa))}</p>
          <div className="mt-1.5 space-y-0.5 text-xs text-slate-400">
            <p>
              {fmtRp(s.pemasukan)} income{perkiraanGaji > 0 ? " (includes salary not received yet)" : ""}
            </p>
            <p>− {fmtRp(s.dibudget)} budgeted</p>
            {s.diLuarBudget > 0 && <p>− {fmtRp(s.diLuarBudget)} spent outside the budget</p>}
            {s.kelebihan > 0 && <p>− {fmtRp(s.kelebihan)} spent over budget</p>}
            {s.keGoals.map((g) => (
              <p key={g.nama} className={g.jumlah > 0 ? "text-sky-200" : undefined}>
                {g.jumlah > 0 ? `− ${fmtRp(g.jumlah)} set aside for ${g.nama}` : `+ ${fmtRp(-g.jumlah)} used from ${g.nama}`}
              </p>
            ))}
          </div>
          <Link href="/uang/goals" className="mt-2 inline-block text-xs text-emerald-300 underline">
            Set aside to a goal
          </Link>
        </div>
      )}
    </section>
  );
}
