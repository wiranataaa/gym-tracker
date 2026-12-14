import { requireOwner } from "@/lib/auth.ts";
import { ambilKeadaan } from "@/lib/finance/keadaan.ts";
import { fmtRp } from "@/lib/finance/uang.ts";
import { todayWIB } from "@/lib/time.ts";
import { catatanSetup } from "../CatatanSetup.tsx";
import { PanelAkun } from "../PanelAkun.tsx";
import { PindahUang } from "../PindahUang.tsx";

export default async function RekeningPage() {
  await requireOwner();
  const setup = await catatanSetup("Accounts");
  if (setup) return setup;

  const k = await ambilKeadaan(todayWIB());
  const fungsi = new Map(k.akun.map((a) => [a.id, a.fungsi]));
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Accounts</h1>
        <p className="px-0.5 text-sm text-slate-400">
          Net: <b className="text-slate-100">{fmtRp(k.kekayaan.bersih)}</b>
        </p>
      </div>
      <PanelAkun akun={k.saldo.map((s) => ({ id: s.id, nama: s.name, jenis: s.kind, saldo: s.saldo, utama: k.akun.find((a) => a.id === s.id)?.isDefault ?? false, fungsi: fungsi.get(s.id) ?? "other" }))} />
      <PindahUang
        akun={k.akun.map((a) => ({ id: a.id, nama: a.name, paylater: a.kind === "paylater", fungsi: a.fungsi }))}
        goals={k.goals.filter((g) => !g.isDone).map((g) => ({ id: g.id, nama: g.name, icon: g.icon, akunId: g.akunId }))}
      />
    </div>
  );
}
