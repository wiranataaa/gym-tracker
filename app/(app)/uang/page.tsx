import Link from "next/link";
import { requireOwner } from "@/lib/auth.ts";
import { awalMinggu } from "@/lib/finance/budget.ts";
import { bacaRingkasanUang, budgetSiap } from "@/lib/finance/db.ts";
import { pengeluaranHarian } from "@/lib/finance/hitung.ts";
import { ambilKeadaan, bulanBerjalan } from "@/lib/finance/keadaan.ts";
import { FUNGSI, IKON_FUNGSI, LABEL_FUNGSI } from "@/lib/finance/metode.ts";
import { fmtRp, fmtRpRingkas } from "@/lib/finance/uang.ts";
import { addDays, tglPendek, tglSingkat, todayWIB } from "@/lib/time.ts";
import { catatanSetup } from "./CatatanSetup.tsx";
import { KartuTagihan } from "./KartuTagihan.tsx";
import { KategoriBulan, type KategoriView } from "./KategoriBulan.tsx";
import { NavBulan } from "./NavBulan.tsx";
import { RingkasanKartu, type RingkasanTab } from "./RingkasanKartu.tsx";
import { TanggalMulai } from "./TanggalMulai.tsx";
import { labelBulan, pilihBulan } from "./util.ts";

// Server action "AI summary" jalan di route ini: kasih waktu cukup buat panggilan AI
export const maxDuration = 60;

const hariAntara = (dari: string, ke: string) => Math.round((Date.UTC(+ke.slice(0, 4), +ke.slice(5, 7) - 1, +ke.slice(8, 10)) - Date.UTC(+dari.slice(0, 4), +dari.slice(5, 7) - 1, +dari.slice(8, 10))) / 86_400_000);

export default async function UangPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  await requireOwner();
  const setup = await catatanSetup("Money");
  if (setup) return setup;

  const today = todayWIB();
  const { bulan: bulanIni, mulai } = await bulanBerjalan(today);
  const bulan = pilihBulan((await searchParams).m, bulanIni);
  const berjalan = bulan === bulanIni;

  const k = await ambilKeadaan(today, bulan);
  const b = k.bulan;
  const namaKat = (id: number | null) => {
    const c = id == null ? null : k.kategori.find((x) => x.id === id);
    return c ? `${c.icon} ${c.name}` : "🧾 Uncategorized";
  };

  const katViews: KategoriView[] = b.perKategori.map((p) => {
    const pos = p.kategoriId == null ? null : k.pos.find((x) => x.kategoriId === p.kategoriId);
    return { id: p.kategoriId, label: namaKat(p.kategoriId), jumlah: p.jumlah, persen: p.persen, budget: pos?.budget ?? null, status: pos ? pos.status : null };
  });

  // Ringkasan AI yang sudah pernah dibuat (nggak bayar AI lagi buat membaca)
  const sedia = await budgetSiap();
  const mingguIni = awalMinggu(today);
  const [rIni, rLalu, rBulan] = sedia
    ? await Promise.all([bacaRingkasanUang("week", mingguIni), bacaRingkasanUang("week", addDays(mingguIni, -7)), bacaRingkasanUang("month", bulan)])
    : [null, null, null];
  const simpan = (r: Awaited<ReturnType<typeof bacaRingkasanUang>>) => (r ? { teks: r.teks, dibuat: r.dibuat, aiWritten: r.aiWritten } : null);
  const tabRingkasan: RingkasanTab[] = [
    { id: "week", label: "This week", kind: "week", period: mingguIni, saved: simpan(rIni) },
    { id: "lastweek", label: "Last week", kind: "week", period: addDays(mingguIni, -7), saved: simpan(rLalu) },
    { id: "month", label: berjalan ? "This month" : labelBulan(bulan, mulai), kind: "month", period: bulan, saved: simpan(rBulan) },
  ];
  const t = k.totalPos;

  const harian = berjalan ? pengeluaranHarian(k.txs, today, 14) : [];
  const maksHarian = Math.max(1, ...harian.map((d) => d.jumlah));
  const belumAdaSaldo = k.saldo.every((s) => s.saldo === 0);
  const persenKeluar = b.masuk > 0 ? Math.min(100, Math.round((b.keluar / b.masuk) * 100)) : b.keluar > 0 ? 100 : 0;
  const belumMulai = k.mulai != null && today < k.mulai;
  const hariLagi = k.mulai ? hariAntara(today, k.mulai) : 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Overview</h1>
        <NavBulan dasar="/uang" bulan={bulan} bulanIni={bulanIni} mulai={mulai} />
      </div>

      {belumMulai && k.mulai && (
        <div className="space-y-1 rounded-2xl border border-sky-300/20 bg-sky-400/10 p-4 text-sm">
          <p className="font-medium">
            🗓️ Tracking starts {tglPendek(k.mulai)} ({hariLagi === 1 ? "tomorrow" : `in ${hariLagi} days`})
          </p>
          <p className="text-slate-300">Until then the bot won’t nag you. Use the time to set up: real balances and each account’s purpose (Accounts), your goals (Goals), and budgets (below).</p>
        </div>
      )}

      <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
        <p className="text-xs text-slate-400">Net money (accounts minus paylater debt)</p>
        <p className="text-3xl font-semibold">{fmtRp(k.kekayaan.bersih)}</p>
        <div className="grid grid-cols-3 gap-2 text-xs">
          {FUNGSI.filter((f) => f !== "other" || k.perFungsi.other !== 0).map((f) => (
            <div key={f} className="rounded-xl bg-black/20 p-2.5">
              <p className="text-slate-400">
                {IKON_FUNGSI[f]} {LABEL_FUNGSI[f]}
              </p>
              <p className="mt-0.5 text-sm font-semibold">{fmtRpRingkas(k.perFungsi[f])}</p>
            </div>
          ))}
          <div className="rounded-xl bg-black/20 p-2.5">
            <p className="text-slate-400">💳 Paylater owed</p>
            <p className={`mt-0.5 text-sm font-semibold ${k.kekayaan.utang > 0 ? "text-amber-200" : ""}`}>{fmtRpRingkas(k.kekayaan.utang)}</p>
          </div>
          <div className="rounded-xl bg-black/20 p-2.5">
            <p className="text-slate-400">Free (after goals)</p>
            <p className={`mt-0.5 text-sm font-semibold ${k.bebas < 0 ? "text-red-300" : ""}`}>{fmtRpRingkas(k.bebas)}</p>
          </div>
        </div>
        {belumAdaSaldo && (
          <p className="text-sm text-amber-200">
            Balances are all 0 for now. Open <Link href="/uang/rekening" className="underline">Accounts</Link> and set the real balance once.
          </p>
        )}
      </section>

      {berjalan && <KartuTagihan tagihan={k.tagihan} tautan />}

      <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
        <p className="text-sm font-medium text-slate-300">{labelBulan(bulan, mulai)}</p>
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

      {sedia && <RingkasanKartu tabs={tabRingkasan} />}

      <Link href="/uang/budget" className="block rounded-2xl border border-white/5 bg-white/[0.04] p-4 active:bg-white/10">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-slate-300">📊 Budget</p>
          <span className="text-xs text-slate-500">Open →</span>
        </div>
        {t.totalBudget > 0 ? (
          <>
            <p className={`mt-1 text-lg font-semibold ${t.sisa < 0 ? "text-red-300" : ""}`}>{t.sisa >= 0 ? `${fmtRp(t.sisa)} left` : `${fmtRp(-t.sisa)} over`}</p>
            <p className="text-xs text-slate-400">
              {fmtRp(t.terpakai)} of {fmtRp(t.totalBudget)} budgeted{t.jumlahLewat > 0 ? ` · ${t.jumlahLewat} category over` : ""}
            </p>
          </>
        ) : (
          <p className="mt-1 text-sm text-slate-400">{sedia ? "Set a monthly budget for each category and see what’s left." : "Needs one setup step (the 018 SQL file)."}</p>
        )}
      </Link>

      <div>
        <p className="mb-2 px-1 text-sm font-medium text-slate-300">Where it went</p>
        <KategoriBulan items={katViews} />
      </div>

      <TanggalMulai tanggal={k.mulai} />

      <a href="/api/export/uang" className="block rounded-2xl border border-white/5 bg-white/[0.04] p-4 text-sm text-slate-300 active:bg-white/10">
        📤 Export all entries to CSV (Google Sheets)
      </a>
    </div>
  );
}
