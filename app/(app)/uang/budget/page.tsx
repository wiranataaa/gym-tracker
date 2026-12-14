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
import { KartuTabungan } from "../KartuTabungan.tsx";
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
  const persen = t.totalBudget > 0 ? Math.min(100, Math.round((t.terpakai / t.totalBudget) * 100)) : 0;
  const pemasukan = k.bulan.masuk;
  // Pemasukan yang dipakai merencanakan: yang sudah tercatat di siklus ini, kalau belum ada pakai gaji yang diharapkan
  const rencanaMasuk = pemasukan > 0 ? pemasukan : (k.gajiBulanan ?? 0);
  const tab = k.tabungan;
  const belumDijatah = rencanaMasuk - t.totalBudget - tab.totalBulanan;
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
        {rencanaMasuk > 0 ? (
          <div className="space-y-1 rounded-xl bg-black/20 p-3">
            <p className="text-xs text-slate-400">Income {pemasukan > 0 ? "(logged)" : "(expected, not logged yet)"} minus budgets</p>
            <p className={`text-2xl font-semibold ${belumDijatah < 0 ? "text-red-300" : belumDijatah === 0 ? "text-emerald-300" : ""}`}>
              {belumDijatah > 0 ? `${fmtRp(belumDijatah)} not assigned yet` : belumDijatah < 0 ? `${fmtRp(-belumDijatah)} over-assigned` : "Every rupiah has a job ✅"}
            </p>
            <p className="text-xs text-slate-400">
              {fmtRp(rencanaMasuk)} income − {fmtRp(t.totalBudget)} budgeted{tab.totalBulanan > 0 ? ` − ${fmtRp(tab.totalBulanan)} savings plan` : ""}
            </p>
          </div>
        ) : (
          <p className="rounded-xl bg-black/20 p-3 text-xs text-slate-400">Add your usual income under “Budget month and income” (bottom of this page) to see how much is still unassigned as you set each budget.</p>
        )}
        {t.totalBudget === 0 ? (
          <p className="text-sm text-slate-400">No budgets yet. Give each category below a monthly number. They stay the same every month until you change them.</p>
        ) : (
          <>
            <p className={`text-3xl font-semibold ${t.sisa < 0 ? "text-red-300" : ""}`}>{t.sisa >= 0 ? `${fmtRp(t.sisa)} left` : `${fmtRp(-t.sisa)} over`}</p>
            <div className="h-3 overflow-hidden rounded-full bg-white/10">
              <div className={`h-full rounded-full ${t.sisa < 0 ? "bg-red-400" : persen >= 80 ? "bg-amber-400" : "bg-emerald-400"}`} style={{ width: `${persen}%` }} />
            </div>
            <p className="text-xs text-slate-400">
              {fmtRp(t.terpakai)} spent of {fmtRp(t.totalBudget)} budgeted
              {t.jumlahLewat > 0 && ` · ${t.jumlahLewat} over`}
            </p>
            {pemasukan > 0 && <p className="text-xs text-slate-500">Budgets add up to {Math.round((t.totalBudget / pemasukan) * 100)}% of this month’s income ({fmtRp(pemasukan)}).</p>}
            {t.tanpaBudget > 0 && <p className="text-xs text-amber-200">{fmtRp(t.tanpaBudget)} was spent in categories without a budget.</p>}
          </>
        )}
        {masaDepan && <p className="text-xs text-sky-200">Planning ahead: this month starts with the numbers carried over from before. Change what you want.</p>}
      </section>

      <KartuTabungan
        goals={k.goals.filter((g) => !g.isDone).map((g) => ({ id: g.id, nama: g.name, icon: g.icon, bulanan: g.bulanan, disetor: tab.items.find((i) => i.goalId === g.id)?.disetor ?? 0, terkumpul: g.terkumpul, target: g.targetIdr }))}
        total={tab.totalBulanan}
        disetor={tab.totalDisetor}
      />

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
