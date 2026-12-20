import { requireOwner } from "@/lib/auth.ts";
import { sisaUntukTabungan } from "@/lib/finance/budget.ts";
import { budgetSiap } from "@/lib/finance/db.ts";
import { progresGoal } from "@/lib/finance/hitung.ts";
import { BagiSisa } from "../BagiSisa.tsx";
import { bulanDari, geserBulan } from "@/lib/finance/hitung.ts";
import { ambilKeadaan, bulanBerjalan } from "@/lib/finance/keadaan.ts";
import { fmtRp } from "@/lib/finance/uang.ts";
import { todayWIB } from "@/lib/time.ts";
import { catatanSetup } from "../CatatanSetup.tsx";
import { KartuPos, type KartuPosData } from "../KartuPos.tsx";
import { NavBulan } from "../NavBulan.tsx";
import { RingkasanBudget } from "../RingkasanBudget.tsx";
import { TambahPos } from "../TambahPos.tsx";
import { labelBulan, pilihBulan } from "../util.ts";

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
  const masaDepan = bulan > bulanIni;
  const tabung = sisaUntukTabungan(k.pemasukan.total, t, k.pos);
  const goalAktif = k.goals
    .filter((g) => !g.isDone)
    .map((g) => ({ id: g.id, nama: g.name, jatah: k.jatahGoal?.get(g.id) ?? null, disetor: k.tabungan.items.find((i) => i.goalId === g.id)?.disetor ?? 0, perBulan: progresGoal(g, today).perBulan }));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Budget</h1>
        <NavBulan dasar="/uang/budget" bulan={bulan} bulanIni={bulanIni} bulanMaks={bulanMaks} mulai={mulai} />
      </div>

      <RingkasanBudget s={tabung} perkiraanGaji={k.pemasukan.perkiraan} />

      {tabung.pemasukan > 0 && goalAktif.length > 0 && (
        k.jatahGoal ? (
          <BagiSisa
            key={`${bulan}-${goalAktif.map((g) => g.jatah ?? 0).join("-")}`}
            bulan={bulan}
            sisa={tabung.sisa}
            goals={goalAktif}
          />
        ) : (
          <div className="rounded-2xl border border-amber-300/20 bg-amber-400/10 p-4 text-sm text-slate-300">
            To share the leftover between your goals, run <b>supabase/027_money_jatah_goal.sql</b> in Supabase first.
          </div>
        )
      )}

      <div className="space-y-1 px-1">
        <p className="text-sm font-medium text-slate-300">{labelBulan(bulan, mulai)}</p>
        {t.totalBudget === 0 && <p className="text-sm text-slate-400">No budgets yet. Give each category below a monthly number. They stay the same every month until you change them.</p>}
        {t.tanpaBudget > 0 && <p className="text-xs text-amber-200">{fmtRp(t.tanpaBudget)} was spent in categories without a budget.</p>}
        {masaDepan && <p className="text-xs text-sky-200">Planning ahead: this month starts with the numbers carried over from before. Change what you want.</p>}
      </div>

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

      <p className="px-1 text-xs text-slate-500">Fixed items (family support, rent) show “to pay” until you log them. Entertainment also gets a weekly allowance (monthly budget ÷ weeks in the month). Spending on a paylater counts the day you buy.</p>
    </div>
  );
}
