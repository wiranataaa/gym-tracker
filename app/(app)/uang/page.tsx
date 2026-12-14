import Link from "next/link";
import { requireOwner } from "@/lib/auth.ts";
import { keuanganSiap } from "@/lib/finance/db.ts";
import { geserBulan, pengeluaranHarian, progresGoal, statusBudget } from "@/lib/finance/hitung.ts";
import { ambilKeadaan } from "@/lib/finance/keadaan.ts";
import { fmtRp, fmtRpRingkas } from "@/lib/finance/uang.ts";
import { signedPhotoUrls } from "@/lib/nutrition/db.ts";
import { tglPendek, tglSingkat, todayWIB } from "@/lib/time.ts";
import { DaftarTx, type TxView } from "./DaftarTx.tsx";
import { FormCatat } from "./FormCatat.tsx";
import { KategoriBulan, type KategoriView } from "./KategoriBulan.tsx";
import { PanelAkun } from "./PanelAkun.tsx";
import { PanelGoals, type GoalView } from "./PanelGoals.tsx";

const NAMA_BULAN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const labelBulan = (b: string) => `${NAMA_BULAN[+b.slice(5, 7) - 1]} ${b.slice(0, 4)}`;

export default async function UangPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  await requireOwner();
  const today = todayWIB();
  const bulanIni = today.slice(0, 7);
  const { m } = await searchParams;
  const bulan = m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) && m <= bulanIni ? m : bulanIni;
  const berjalan = bulan === bulanIni;

  if (!(await keuanganSiap())) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Money</h1>
        <div className="space-y-2 rounded-2xl border border-amber-300/20 bg-amber-400/10 p-4 text-sm">
          <p className="font-medium">One setup step is left</p>
          <p className="text-slate-300">
            The database needs the money tables first. Run the file <b>supabase/016_keuangan.sql</b> in Supabase (SQL Editor → New query → paste → Run). Claude Code will walk you through it.
          </p>
        </div>
      </div>
    );
  }

  const k = await ambilKeadaan(today, bulan);
  const b = k.bulan;
  const namaKat = (id: number | null) => {
    const c = id == null ? null : k.kategori.find((x) => x.id === id);
    return c ? `${c.icon} ${c.name}` : "🧾 Uncategorized";
  };
  const namaAkun = (id: number | null) => k.akun.find((a) => a.id === id)?.name ?? "?";

  const txBulan = k.txs.filter((t) => t.tanggal.startsWith(bulan)).sort((a, z) => (a.tanggal === z.tanggal ? z.id - a.id : a.tanggal < z.tanggal ? 1 : -1));
  const fotos = await signedPhotoUrls(txBulan.map((t) => t.fotoPath ?? "").filter(Boolean));
  const txViews: TxView[] = txBulan.map((t) => ({
    id: t.id,
    tanggal: t.tanggal,
    tanggalLabel: tglPendek(t.tanggal),
    jenis: t.jenis,
    jumlah: t.jumlah,
    akunId: t.akunId,
    akunNama: namaAkun(t.akunId),
    keAkunNama: t.keAkunId ? namaAkun(t.keAkunId) : null,
    kategoriId: t.kategoriId,
    kategoriLabel: namaKat(t.kategoriId),
    catatan: t.catatan,
    fotoUrl: t.fotoPath ? (fotos.get(t.fotoPath) ?? null) : null,
  }));

  const pilih = (arr: { id: number; icon?: string; name: string }[]) => arr.map((c) => ({ id: c.id, label: `${c.icon ?? ""} ${c.name}`.trim() }));
  const katPilihan = { expense: pilih(k.kategori.filter((c) => c.kind === "expense")), income: pilih(k.kategori.filter((c) => c.kind === "income")) };
  const akunPilihan = {
    semua: k.akun.map((a) => ({ id: a.id, label: `${a.kind === "paylater" ? "💳" : "🏦"} ${a.name}` })),
    bank: k.akun.filter((a) => a.kind !== "paylater").map((a) => ({ id: a.id, label: `🏦 ${a.name}` })),
  };

  const katViews: KategoriView[] = b.perKategori.map((p) => {
    const c = p.kategoriId == null ? null : k.kategori.find((x) => x.id === p.kategoriId);
    return { id: p.kategoriId, label: namaKat(p.kategoriId), jumlah: p.jumlah, persen: p.persen, budget: c?.budgetIdr ?? null, status: c?.budgetIdr ? statusBudget(p.jumlah, c.budgetIdr) : null };
  });
  const adaPengeluaran = new Set(b.perKategori.map((p) => p.kategoriId));
  const katKosong = k.kategori.filter((c) => c.kind === "expense" && !adaPengeluaran.has(c.id)).map((c) => ({ id: c.id, label: `${c.icon} ${c.name}`, budget: c.budgetIdr }));
  // kategori yang punya budget tapi belum ada pengeluaran bulan ini tetap ditampilkan
  for (const c of k.kategori.filter((x) => x.kind === "expense" && x.budgetIdr && !adaPengeluaran.has(x.id))) {
    katViews.push({ id: c.id, label: `${c.icon} ${c.name}`, jumlah: 0, persen: 0, budget: c.budgetIdr, status: "aman" });
  }

  const goalViews: GoalView[] = k.goals.map((g) => {
    const p = progresGoal(g, today);
    return {
      id: g.id, nama: g.name, icon: g.icon, target: g.targetIdr, terkumpul: g.terkumpul, persen: p.persen, sisa: p.sisa, tercapai: p.tercapai, isDone: g.isDone,
      deadline: g.deadline, deadlineLabel: g.deadline ? tglSingkat(g.deadline) + ` ${g.deadline.slice(0, 4)}` : null, bulanTersisa: p.bulanTersisa, perBulan: p.perBulan, terlambat: p.terlambat,
    };
  });

  const harian = berjalan ? pengeluaranHarian(k.txs, today, 14) : [];
  const maksHarian = Math.max(1, ...harian.map((d) => d.jumlah));
  const belumAdaSaldo = k.saldo.every((s) => s.saldo === 0);
  const persenKeluar = b.masuk > 0 ? Math.min(100, Math.round((b.keluar / b.masuk) * 100)) : b.keluar > 0 ? 100 : 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Money</h1>
        <div className="flex items-center gap-1 text-sm">
          <Link href={`/uang?m=${geserBulan(bulan, -1)}`} className="rounded-lg bg-white/10 px-3 py-2" aria-label="Previous month">
            ‹
          </Link>
          <span className="min-w-28 text-center">{berjalan ? "This month" : labelBulan(bulan)}</span>
          {berjalan ? (
            <span className="rounded-lg px-3 py-2 text-slate-600">›</span>
          ) : (
            <Link href={`/uang?m=${geserBulan(bulan, 1)}`} className="rounded-lg bg-white/10 px-3 py-2" aria-label="Next month">
              ›
            </Link>
          )}
        </div>
      </div>

      <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
        <p className="text-xs text-slate-400">Net money (accounts minus paylater debt)</p>
        <p className="text-3xl font-semibold">{fmtRp(k.kekayaan.bersih)}</p>
        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="rounded-xl bg-black/20 p-2.5">
            <p className="text-slate-400">In accounts</p>
            <p className="mt-0.5 text-sm font-semibold">{fmtRpRingkas(k.kekayaan.uang)}</p>
          </div>
          <div className="rounded-xl bg-black/20 p-2.5">
            <p className="text-slate-400">Paylater owed</p>
            <p className={`mt-0.5 text-sm font-semibold ${k.kekayaan.utang > 0 ? "text-amber-200" : ""}`}>{fmtRpRingkas(k.kekayaan.utang)}</p>
          </div>
          <div className="rounded-xl bg-black/20 p-2.5">
            <p className="text-slate-400">Free (after goals)</p>
            <p className={`mt-0.5 text-sm font-semibold ${k.bebas < 0 ? "text-red-300" : ""}`}>{fmtRpRingkas(k.bebas)}</p>
          </div>
        </div>
        {belumAdaSaldo && <p className="text-sm text-amber-200">Balances are all 0 for now. Tap “Set” on each account below and enter the real balance once.</p>}
      </section>

      <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
        <p className="text-sm font-medium text-slate-300">{labelBulan(bulan)}</p>
        <div className="grid grid-cols-3 gap-2 text-xs">
          <div>
            <p className="text-slate-400">Income</p>
            <p className="mt-0.5 text-sm font-semibold text-emerald-300">{fmtRp(b.masuk)}</p>
          </div>
          <div>
            <p className="text-slate-400">Spent</p>
            <p className="mt-0.5 text-sm font-semibold">{fmtRp(b.keluar)}</p>
          </div>
          <div>
            <p className="text-slate-400">Left</p>
            <p className={`mt-0.5 text-sm font-semibold ${b.sisa < 0 ? "text-red-300" : ""}`}>{fmtRp(b.sisa)}</p>
          </div>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-white/10">
          <div className={`h-full rounded-full ${persenKeluar >= 100 ? "bg-red-400" : persenKeluar >= 80 ? "bg-amber-400" : "bg-emerald-400"}`} style={{ width: `${persenKeluar}%` }} />
        </div>
        <p className="text-xs text-slate-400">
          {b.masuk > 0 ? `${persenKeluar}% of income spent` : "No income logged yet. Log it like: +15jt gaji"}
          {b.rataPerHari > 0 && ` · average ${fmtRp(b.rataPerHari)}/day`}
          {b.proyeksiKeluar != null && ` · on pace for ${fmtRp(b.proyeksiKeluar)}`}
        </p>
        <p className="text-xs text-slate-500">Paylater purchases count on the day you buy, and paying the paylater off is not counted again.</p>
      </section>

      {berjalan && <FormCatat />}

      {harian.length > 0 && (
        <section className="rounded-2xl border border-white/5 bg-white/[0.04] p-4">
          <p className="mb-2 text-sm font-medium text-slate-300">Last 14 days</p>
          <div className="flex h-20 items-end gap-1">
            {harian.map((d) => (
              <div key={d.tanggal} className="flex-1" title={`${tglSingkat(d.tanggal)}: ${fmtRp(d.jumlah)}`}>
                <div className={`w-full rounded-t ${d.jumlah > 0 ? "bg-sky-400" : "bg-white/10"}`} style={{ height: `${d.jumlah > 0 ? Math.max(6, Math.round((d.jumlah / maksHarian) * 100)) : 4}%` }} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-slate-500">
            <span>{tglSingkat(harian[0].tanggal)}</span>
            <span>tallest {fmtRpRingkas(maksHarian)}</span>
            <span>{tglSingkat(harian[harian.length - 1].tanggal)}</span>
          </div>
        </section>
      )}

      <div>
        <p className="mb-2 px-1 text-sm font-medium text-slate-300">Where it went</p>
        <KategoriBulan items={katViews} tanpaPengeluaran={katKosong} />
      </div>

      <div>
        <p className="mb-2 px-1 text-sm font-medium text-slate-300">🎯 Goals</p>
        <PanelGoals goals={goalViews} perluPerBulan={k.perluPerBulan} rataTabungan={k.rataTabungan} />
      </div>

      <div>
        <p className="mb-2 px-1 text-sm font-medium text-slate-300">🏦 Accounts</p>
        <PanelAkun akun={k.saldo.map((s) => ({ id: s.id, nama: s.name, jenis: s.kind, saldo: s.saldo, utama: k.akun.find((a) => a.id === s.id)?.isDefault ?? false }))} />
      </div>

      <div>
        <p className="mb-2 px-1 text-sm font-medium text-slate-300">Entries · {labelBulan(bulan)}</p>
        <DaftarTx items={txViews} kategori={katPilihan} akun={akunPilihan} />
      </div>
    </div>
  );
}
