import { requireOwner } from "@/lib/auth.ts";
import { budgetSiap } from "@/lib/finance/db.ts";
import { bulanDari, geserBulan } from "@/lib/finance/hitung.ts";
import { ambilKeadaan, bulanBerjalan } from "@/lib/finance/keadaan.ts";
import { fmtRp } from "@/lib/finance/uang.ts";
import { todayWIB } from "@/lib/time.ts";
import { catatanSetup } from "../CatatanSetup.tsx";
import { KartuPos, type KartuPosData } from "../KartuPos.tsx";
import { NavBulan } from "../NavBulan.tsx";
import { TambahPos } from "../TambahPos.tsx";
import { labelBulan, pilihBulan } from "../util.ts";
import { PengaturanBudget } from "../PengaturanBudget.tsx";

export default async function BudgetPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  await requireOwner();
  const setup = await catatanSetup("Budget");
  if (setup) return setup;
  if (!(await budgetSiap())) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Budget</h1>
        <div className="space-y-2 rounded-2xl border border-amber-300/20 bg-amber-400/10 p-4 text-sm">
          <p className="font-medium">One setup step is left</p>
          <p className="text-slate-300">
            The database needs the file <b>supabase/018_money_budget.sql</b>. In Supabase: SQL Editor → New query → paste the file’s contents → Run. Claude Code will walk you through it.
          </p>
        </div>
      </div>
    );
  }

  const today = todayWIB();
  const { bulan: bulanIni, mulai } = await bulanBerjalan(today);
  const bulanMaks = geserBulan(bulanIni, 1);
  const bulan = pilihBulan((await searchParams).m, bulanIni, bulanMaks);
  const k = await ambilKeadaan(today, bulan);
  const t = k.totalPos;

  const ex = k.kategori.filter((c) => c.kind === "expense");
  const terpakaiBulan = (id: number) => k.txs.filter((x) => x.jenis === "expense" && x.kategoriId === id && bulanDari(x.tanggal, mulai) === bulan).reduce((a, x) => a + x.jumlah, 0);
  const kartu: KartuPosData[] = ex.map((c) => ({ kategoriId: c.id, nama: c.name, icon: c.icon, tetap: c.tetap, mingguan: c.mingguan, pos: k.pos.find((p) => p.kategoriId === c.id) ?? null, terpakaiBulan: terpakaiBulan(c.id) }));
  const adaBudget = kartu.filter((x) => x.pos);
  const tanpa = kartu.filter((x) => !x.pos);
  const tab = k.tabungan;
  const income = k.pemasukan;
  const belumDijatah = income.total - t.totalBudget - tab.totalAlokasi;
  // Sisa budget yang belum kepakai di pos fleksibel: kalau siklus berakhir segini, inilah yang "hemat"
  const sisaHemat = k.pos.filter((p) => !p.tetap && p.sisa > 0);
  const totalHemat = sisaHemat.reduce((a, p) => a + p.sisa, 0);
  const masaDepan = bulan > bulanIni;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Budget</h1>
        <NavBulan dasar="/uang/budget" bulan={bulan} bulanIni={bulanIni} bulanMaks={bulanMaks} mulai={mulai} />
      </div>

      <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
        <p className="text-sm font-medium text-slate-300">{labelBulan(bulan, mulai)}</p>

        <div className="space-y-1 rounded-xl bg-black/20 p-3">
          <div className="flex items-baseline justify-between">
            <p className="text-sm font-medium">💰 Income</p>
            <p className="text-lg font-semibold">{fmtRp(income.total)}</p>
          </div>
          {income.sumber.length === 0 ? (
            <p className="text-xs text-slate-400">Nothing logged yet. Add income on the Daily tab (salary, sales, side jobs), or set your usual salary under “Budget month and income” below.</p>
          ) : (
            income.sumber.map((x) => (
              <p key={`${x.nama}-${x.perkiraan}`} className="flex justify-between text-xs text-slate-300">
                <span>
                  {x.icon} {x.nama}
                  {x.perkiraan && <span className="text-slate-500"> (expected, not logged yet)</span>}
                </span>
                <span>{fmtRp(x.jumlah)}</span>
              </p>
            ))
          )}
        </div>

        <div className="space-y-1 rounded-xl bg-black/20 p-3 text-sm">
          <p className="flex justify-between text-slate-300">
            <span>Budgets</span>
            <span>− {fmtRp(t.totalBudget)}</span>
          </p>
          <p className="flex justify-between text-slate-300">
            <span>Goals</span>
            <span>− {fmtRp(tab.totalAlokasi)}</span>
          </p>
          {tab.items.map((i) => (
            <p key={i.goalId} className="flex justify-between pl-3 text-xs text-slate-400">
              <span>
                {i.icon} {i.nama}
              </span>
              <span>
                {fmtRp(i.alokasi)}
                {i.disetor > 0 && <span className="text-sky-200"> · set aside {fmtRp(i.disetor)}</span>}
              </span>
            </p>
          ))}
          {tab.items.length === 0 && <p className="pl-3 text-xs text-slate-500">Set how much to save per month for each goal on the Goals tab.</p>}
          <div className="border-t border-white/10 pt-2">
            <p className={`text-xl font-semibold ${belumDijatah < 0 ? "text-red-300" : belumDijatah === 0 && income.total > 0 ? "text-emerald-300" : ""}`}>
              {income.total === 0 ? "Left to assign: add income first" : belumDijatah > 0 ? `${fmtRp(belumDijatah)} left to assign` : belumDijatah < 0 ? `${fmtRp(-belumDijatah)} over-assigned` : "Every rupiah has a job ✅"}
            </p>
            <p className="text-xs text-slate-500">Income − budgets − goals. Money you set aside for a goal is counted once, so it never gets subtracted twice.</p>
          </div>
        </div>

        {t.totalBudget === 0 && <p className="text-sm text-slate-400">No budgets yet. Give each category below a monthly number. They stay the same every month until you change them.</p>}
        {t.tanpaBudget > 0 && <p className="text-xs text-amber-200">{fmtRp(t.tanpaBudget)} was spent in categories without a budget.</p>}
        {masaDepan && <p className="text-xs text-sky-200">Planning ahead: this month starts with the numbers carried over from before. Change what you want.</p>}
      </section>

      {totalHemat > 0 && t.totalBudget > 0 && (
        <section className="space-y-2 rounded-2xl border border-emerald-300/15 bg-emerald-400/[0.06] p-4">
          <p className="text-sm font-medium text-emerald-100">🧹 Unspent so far: {fmtRp(totalHemat)}</p>
          <p className="text-xs text-slate-300">{sisaHemat.map((p) => `${p.icon} ${p.nama} ${fmtRp(p.sisa)}`).join(" · ")}</p>
          <p className="text-xs text-slate-400">When the month ends, move what is still left into a goal (Accounts → Move money, pick the goal) so it doesn’t quietly get spent. Fixed bills are not counted here.</p>
        </section>
      )}

      <div className="space-y-3">
        {adaBudget.map((x) => (
          <KartuPos key={`${x.kategoriId}-${bulan}-${x.pos?.budget}-${x.pos?.terpakai}`} d={x} bulan={bulan} mulai={mulai} />
        ))}
      </div>

      {tanpa.length > 0 && (
        <div className="space-y-2">
          <p className="px-1 text-sm font-medium text-slate-300">No budget yet</p>
          {tanpa.map((x) => (
            <KartuPos key={`${x.kategoriId}-${bulan}-none`} d={x} bulan={bulan} mulai={mulai} />
          ))}
        </div>
      )}

      <TambahPos bulan={bulan} mulai={mulai} />

      <PengaturanBudget gaji={k.gajiBulanan} mulai={mulai} />

      <p className="px-1 text-xs text-slate-500">Fixed items (family support, rent) show “to pay” until you log them. Entertainment also gets a weekly allowance (monthly budget ÷ weeks in the month). Spending on a paylater counts the day you buy.</p>
    </div>
  );
}
