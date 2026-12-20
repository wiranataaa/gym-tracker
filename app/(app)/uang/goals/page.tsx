import { requireOwner } from "@/lib/auth.ts";
import { progresGoal } from "@/lib/finance/hitung.ts";
import { ambilKeadaan } from "@/lib/finance/keadaan.ts";
import { fmtRp } from "@/lib/finance/uang.ts";
import { tglSingkat, todayWIB } from "@/lib/time.ts";
import { catatanSetup } from "../CatatanSetup.tsx";
import { PanelGoals, type GoalView } from "../PanelGoals.tsx";

export default async function GoalsPage() {
  await requireOwner();
  const setup = await catatanSetup("Goals");
  if (setup) return setup;

  const today = todayWIB();
  const k = await ambilKeadaan(today);
  const namaAkun = (id: number | null) => k.akun.find((a) => a.id === id)?.name ?? null;
  const goalViews: GoalView[] = k.goals.map((g) => {
    const p = progresGoal(g, today);
    return {
      id: g.id, nama: g.name, icon: g.icon, target: g.targetIdr, terkumpul: g.terkumpul, persen: p.persen, sisa: p.sisa, tercapai: p.tercapai, isDone: g.isDone,
      deadline: g.deadline, deadlineLabel: g.deadline ? `${tglSingkat(g.deadline)} ${g.deadline.slice(0, 4)}` : null, bulanTersisa: p.bulanTersisa, perBulan: p.perBulan, terlambat: p.terlambat,
      akunId: g.akunId, akunNama: namaAkun(g.akunId), bulanan: k.jatahGoal?.get(g.id) ?? null, disetorSiklus: k.tabungan.items.find((i) => i.goalId === g.id)?.disetor ?? 0,
    };
  });
  const total = k.goals.filter((g) => !g.isDone).reduce((a, g) => a + g.terkumpul, 0);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Goals</h1>
      {total > 0 && <p className="px-1 text-sm text-slate-400">Set aside so far: <b className="text-slate-100">{fmtRp(total)}</b></p>}
      {k.tabungan.totalAlokasi > 0 && (
        <p className="px-1 text-sm text-slate-400">
          This month: <b className="text-slate-100">{fmtRp(k.tabungan.totalDisetor)}</b> set aside of {fmtRp(k.tabungan.totalAlokasi)} planned. What you set aside also comes off “left from this month’s income” in the Income tab; using it later does not.
        </p>
      )}
      <PanelGoals goals={goalViews} perluPerBulan={k.perluPerBulan} rataTabungan={k.rataTabungan} akun={k.akun.filter((a) => a.kind !== "paylater").map((a) => ({ id: a.id, nama: a.name }))} pos={k.kategori.filter((c) => c.kind === "expense").map((c) => ({ id: c.id, label: c.name }))} />
    </div>
  );
}
