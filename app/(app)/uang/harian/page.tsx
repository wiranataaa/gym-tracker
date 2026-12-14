import { requireOwner } from "@/lib/auth.ts";
import { ambilKeadaan, bulanBerjalan } from "@/lib/finance/keadaan.ts";
import { bulanDari } from "@/lib/finance/hitung.ts";
import { fmtRp } from "@/lib/finance/uang.ts";
import { signedPhotoUrls } from "@/lib/nutrition/db.ts";
import { tglPendek, todayWIB } from "@/lib/time.ts";
import { catatanSetup } from "../CatatanSetup.tsx";
import { DaftarTx, type TxView } from "../DaftarTx.tsx";
import { FormCatat } from "../FormCatat.tsx";
import { FormPemasukan } from "../FormPemasukan.tsx";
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
    return c ? `${c.icon} ${c.name}` : "🧾 Uncategorized";
  };
  const namaAkun = (id: number | null) => k.akun.find((a) => a.id === id)?.name ?? "?";

  const txBulan = k.txs.filter((t) => bulanDari(t.tanggal, mulai) === bulan).sort((a, z) => (a.tanggal === z.tanggal ? z.id - a.id : a.tanggal < z.tanggal ? 1 : -1));
  const fotos = await signedPhotoUrls(txBulan.map((t) => t.fotoPath ?? "").filter(Boolean));
  const txViews: TxView[] = txBulan.map((t) => ({
    id: t.id, tanggal: t.tanggal, tanggalLabel: tglPendek(t.tanggal), jenis: t.jenis, jumlah: t.jumlah, akunId: t.akunId, akunNama: namaAkun(t.akunId),
    keAkunNama: t.keAkunId ? namaAkun(t.keAkunId) : null, kategoriId: t.kategoriId, kategoriLabel: namaKat(t.kategoriId), catatan: t.catatan,
    fotoUrl: t.fotoPath ? (fotos.get(t.fotoPath) ?? null) : null, metode: t.metode, paylater: k.akun.find((a) => a.id === t.akunId)?.kind === "paylater", cicilan: k.rencana.find((r) => r.txId === t.id)?.bulan ?? 1,
  }));

  const pilih = (arr: { id: number; icon?: string; name: string }[]) => arr.map((c) => ({ id: c.id, label: `${c.icon ?? ""} ${c.name}`.trim() }));
  const katPilihan = { expense: pilih(k.kategori.filter((c) => c.kind === "expense")), income: pilih(k.kategori.filter((c) => c.kind === "income")) };
  const akunPilihan = {
    semua: k.akun.map((a) => ({ id: a.id, label: `${a.kind === "paylater" ? "💳" : a.kind === "cash" ? "👛" : "🏦"} ${a.name}` })),
    bank: k.akun.filter((a) => a.kind !== "paylater").map((a) => ({ id: a.id, label: `${a.kind === "cash" ? "👛" : "🏦"} ${a.name}` })),
  };

  const hariIni = k.txs.filter((t) => t.tanggal === today && t.jenis === "expense").reduce((a, t) => a + t.jumlah, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Daily</h1>
        <NavBulan dasar="/uang/harian" bulan={bulan} bulanIni={bulanIni} mulai={mulai} />
      </div>

      {berjalan && (
        <>
          <p className="px-1 text-sm text-slate-400">Spent today: <b className="text-slate-100">{fmtRp(hariIni)}</b></p>
          <FotoStruk
            akun={k.akun.map((a) => ({ id: a.id, nama: a.name, paylater: a.kind === "paylater", kas: a.kind === "cash" }))}
            kategori={katPilihan.expense}
            hariIni={today}
          />
          <FormCatat />
          <FormPemasukan
            akun={k.akun.filter((a) => a.kind !== "paylater").map((a) => ({ id: a.id, nama: a.name, kas: a.kind === "cash" }))}
            sumber={k.kategori.filter((c) => c.kind === "income").map((c) => ({ id: c.id, nama: c.name, icon: c.icon }))}
            utamaId={(k.akun.find((a) => a.isDefault && a.kind !== "paylater") ?? k.akun.find((a) => a.kind === "bank"))?.id ?? 0}
            hariIni={today}
            gajiBiasa={k.gajiBulanan}
          />
        </>
      )}

      <div>
        <p className="mb-2 px-1 text-sm font-medium text-slate-300">Entries</p>
        <DaftarTx items={txViews} kategori={katPilihan} akun={akunPilihan} />
      </div>
    </div>
  );
}
