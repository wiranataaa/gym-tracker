import { requireOwner } from "@/lib/auth.ts";
import { tautanTagihan } from "@/lib/finance/budget.ts";
import { ambilKeadaan, bulanBerjalan } from "@/lib/finance/keadaan.ts";
import { bulanDari } from "@/lib/finance/hitung.ts";
import { fmtRp } from "@/lib/finance/uang.ts";
import { signedPhotoUrls } from "@/lib/nutrition/db.ts";
import { tglPendek, todayWIB } from "@/lib/time.ts";
import { catatanSetup } from "../CatatanSetup.tsx";
import { DaftarTx, type TxView } from "../DaftarTx.tsx";
import { FormBelanja } from "../FormBelanja.tsx";
import { FormCatat } from "../FormCatat.tsx";
import { FotoStruk } from "../FotoStruk.tsx";
import { NavBulan } from "../NavBulan.tsx";
import { pilihBulan } from "../util.ts";

// Server action "baca struk" jalan di route ini: kasih waktu cukup buat panggilan AI
export const maxDuration = 60;

export default async function HarianPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  await requireOwner();
  const setup = await catatanSetup("Daily");
  if (setup) return setup;

  const today = todayWIB();
  const { bulan: bulanIni, mulai } = await bulanBerjalan(today);
  const bulan = pilihBulan((await searchParams).m, bulanIni);
  const berjalan = bulan === bulanIni;
  const k = await ambilKeadaan(today, bulan);

  const namaKat = (id: number | null) => {
    const c = id == null ? null : k.kategori.find((x) => x.id === id);
    return c ? c.name : "Uncategorized";
  };
  const namaAkun = (id: number | null) => k.akun.find((a) => a.id === id)?.name ?? "?";

  // Catatan sebelum tanggal mulai resmi ditampilkan di bulan pertama, supaya tetap bisa dilihat dan dihapus
  const bulanPertama = k.mulai != null && bulan === bulanDari(k.mulai, mulai);
  const praMulai = (tanggal: string) => bulanPertama && tanggal < k.mulai!;
  const txBulan = k.txs.filter((t) => bulanDari(t.tanggal, mulai) === bulan || praMulai(t.tanggal)).sort((a, z) => (a.tanggal === z.tanggal ? z.id - a.id : a.tanggal < z.tanggal ? 1 : -1));
  const fotos = await signedPhotoUrls(txBulan.map((t) => t.fotoPath ?? "").filter(Boolean));
  const txViews: TxView[] = txBulan.map((t) => ({
    id: t.id, tanggal: t.tanggal, tanggalLabel: tglPendek(t.tanggal), jenis: t.jenis, jumlah: t.jumlah, akunId: t.akunId, akunNama: namaAkun(t.akunId),
    keAkunNama: t.keAkunId ? namaAkun(t.keAkunId) : null, kategoriId: t.kategoriId, kategoriLabel: namaKat(t.kategoriId), catatan: t.catatan,
    fotoUrl: t.fotoPath ? (fotos.get(t.fotoPath) ?? null) : null, metode: t.metode, paylater: k.akun.find((a) => a.id === t.akunId)?.kind === "paylater", cicilan: k.rencana.find((r) => r.txId === t.id)?.bulan ?? 1,
  }));

  const pilih = (arr: { id: number; icon?: string; name: string }[]) => arr.map((c) => ({ id: c.id, label: `${c.name}` }));
  const katPilihan = { expense: pilih(k.kategori.filter((c) => c.kind === "expense")), income: pilih(k.kategori.filter((c) => c.kind === "income")) };
  const tagihanPos = tautanTagihan(k.kategori.filter((c) => c.kind === "expense"), k.akun);
  const katBelanja = katPilihan.expense.map((c) => ({ ...c, tagihanAkunId: tagihanPos.get(c.id) }));
  const akunPilihan = {
    semua: k.akun.map((a) => ({ id: a.id, label: `${a.name}` })),
    bank: k.akun.filter((a) => a.kind !== "paylater").map((a) => ({ id: a.id, label: `${a.name}` })),
  };

  const belanjaHariIni = k.txs.filter((t) => t.tanggal === today && t.jenis === "expense");
  const hariIni = belanjaHariIni.reduce((a, t) => a + t.jumlah, 0);
  const hariIniPaylater = belanjaHariIni.filter((t) => k.akun.find((x) => x.id === t.akunId)?.kind === "paylater").reduce((a, t) => a + t.jumlah, 0);
  const adaPraMulai = txBulan.some((t) => praMulai(t.tanggal));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Daily</h1>
        <NavBulan dasar="/uang/harian" bulan={bulan} bulanIni={bulanIni} mulai={mulai} />
      </div>

      {berjalan && (
        <>
          <p className="px-1 text-sm text-slate-400">
            Spent today: <b className="text-slate-100">{fmtRp(hariIni)}</b>
            {hariIniPaylater > 0 ? ` (${fmtRp(hariIniPaylater)} on paylater, not paid yet)` : ""}
          </p>
          <FotoStruk
            akun={k.akun.map((a) => ({ id: a.id, nama: a.name, paylater: a.kind === "paylater", kas: a.kind === "cash" }))}
            kategori={katBelanja}
            hariIni={today}
          />
          <p className="px-1 pt-1 text-sm font-medium text-slate-300">No receipt? Type it in</p>
          <FormBelanja akun={k.akun.map((a) => ({ id: a.id, nama: a.name, paylater: a.kind === "paylater", utang: a.kind === "paylater" ? (k.saldo.find((x) => x.id === a.id)?.saldo ?? 0) : 0 }))} kategori={katBelanja} hariIni={today} />
          <details className="rounded-2xl border border-white/5 bg-white/[0.02] p-3">
            <summary className="cursor-pointer text-sm text-slate-400">Or write it in one line</summary>
            <div className="mt-3">
              <FormCatat />
            </div>
          </details>
        </>
      )}

      <div>
        <p className="mb-2 px-1 text-sm font-medium text-slate-300">Entries</p>
        {adaPraMulai && (
          <p className="mb-2 px-1 text-xs text-amber-200">Entries dated before {tglPendek(k.mulai!)} change your account balances but don’t count in this month’s budget.</p>
        )}
        <DaftarTx items={txViews} kategori={katPilihan} akun={akunPilihan} />
      </div>
    </div>
  );
}
