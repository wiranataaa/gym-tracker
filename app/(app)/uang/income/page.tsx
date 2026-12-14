import { requireOwner } from "@/lib/auth.ts";
import { sisaPemasukan } from "@/lib/finance/alokasi.ts";
import { bulanDari } from "@/lib/finance/hitung.ts";
import { ambilKeadaan, bulanBerjalan } from "@/lib/finance/keadaan.ts";
import { fmtRp } from "@/lib/finance/uang.ts";
import { tglPendek, todayWIB } from "@/lib/time.ts";
import { catatanSetup } from "../CatatanSetup.tsx";
import { FormPemasukan } from "../FormPemasukan.tsx";
import { NavBulan } from "../NavBulan.tsx";
import { PengaturanBudget } from "../PengaturanBudget.tsx";
import { labelBulan, pilihBulan } from "../util.ts";

export default async function IncomePage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  await requireOwner();
  const setup = await catatanSetup("Income");
  if (setup) return setup;

  const today = todayWIB();
  const { bulan: bulanIni, mulai } = await bulanBerjalan(today);
  const bulan = pilihBulan((await searchParams).m, bulanIni);
  const berjalan = bulan === bulanIni;
  const k = await ambilKeadaan(today, bulan);

  const inc = k.pemasukan;
  const r = sisaPemasukan(inc.total, k.bulan.keluar, k.tabungan.totalDisetor);
  const namaKat = (id: number | null) => (id == null ? "Other income" : (k.kategori.find((c) => c.id === id)?.name ?? "Other income"));
  const namaAkun = (id: number) => k.akun.find((a) => a.id === id)?.name ?? "?";
  const masuk = k.txs
    .filter((t) => t.jenis === "income" && bulanDari(t.tanggal, mulai) === bulan)
    .sort((a, z) => (a.tanggal === z.tanggal ? z.id - a.id : a.tanggal < z.tanggal ? 1 : -1));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Income</h1>
        <NavBulan dasar="/uang/income" bulan={bulan} bulanIni={bulanIni} mulai={mulai} />
      </div>

      <section className="space-y-1 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
        <p className="text-sm font-medium text-slate-300">{labelBulan(bulan, mulai)}</p>
        <p className="text-xs text-slate-400">Left from this month’s income</p>
        <p className={`text-3xl font-semibold ${r.sisa < 0 ? "text-red-300" : ""}`}>{r.sisa < 0 ? `− ${fmtRp(-r.sisa)}` : fmtRp(r.sisa)}</p>
        <div className="space-y-0.5 pt-1 text-xs text-slate-400">
          <p>of {fmtRp(r.total)} income</p>
          <p>− {fmtRp(r.pengeluaran)} spent</p>
          <p>− {fmtRp(r.disisihkan)} set aside for goals</p>
        </div>
      </section>

      <section className="space-y-2 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
        <div className="flex items-baseline justify-between">
          <p className="text-sm font-medium text-slate-300">Where it came from</p>
          <p className="text-sm font-semibold">{fmtRp(inc.total)}</p>
        </div>
        {inc.sumber.length === 0 ? (
          <p className="text-sm text-slate-400">No income yet this month.</p>
        ) : (
          inc.sumber.map((x) => (
            <p key={`${x.nama}-${x.perkiraan}`} className="flex justify-between text-sm">
              <span>
                {x.icon} {x.nama}
                {x.perkiraan && <span className="text-xs text-slate-500"> · expected</span>}
              </span>
              <span>{fmtRp(x.jumlah)}</span>
            </p>
          ))
        )}
      </section>

      {berjalan && (
        <FormPemasukan
          terbuka
          akun={k.akun.filter((a) => a.kind !== "paylater").map((a) => ({ id: a.id, nama: a.name, kas: a.kind === "cash" }))}
          sumber={k.kategori.filter((c) => c.kind === "income").map((c) => ({ id: c.id, nama: c.name, icon: c.icon }))}
          utamaId={(k.akun.find((a) => a.isDefault && a.kind !== "paylater") ?? k.akun.find((a) => a.kind === "bank"))?.id ?? 0}
          hariIni={today}
          gajiBiasa={k.gajiBulanan}
        />
      )}

      {masuk.length > 0 && (
        <section className="space-y-2 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
          <p className="text-sm font-medium text-slate-300">Entries</p>
          {masuk.map((t) => (
            <div key={t.id} className="flex items-start justify-between gap-3 text-sm">
              <div className="min-w-0">
                <p className="truncate">{namaKat(t.kategoriId)}</p>
                <p className="truncate text-xs text-slate-500">
                  {tglPendek(t.tanggal)} · {namaAkun(t.akunId)}
                  {t.catatan && t.catatan !== namaKat(t.kategoriId) ? ` · ${t.catatan}` : ""}
                </p>
              </div>
              <p className="shrink-0">{fmtRp(t.jumlah)}</p>
            </div>
          ))}
          <p className="text-xs text-slate-500">To fix or delete an entry, open it in the Daily tab.</p>
        </section>
      )}

      <PengaturanBudget gaji={k.gajiBulanan} mulai={mulai} />
    </div>
  );
}
