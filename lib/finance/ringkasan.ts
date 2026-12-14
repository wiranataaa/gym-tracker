import { addDays, tglSingkat } from "../time.ts";
import { budgetEfektif, type BudgetRow } from "./budget.ts";
import { akhirSiklus, awalSiklus, bulanDari, geserBulan, hariKe, hariSiklus, labelSiklus, type TxHitung } from "./hitung.ts";

// Data untuk ringkasan AI Money (mingguan / bulanan). SEMUA angka dihitung di sini;
// AI hanya menuliskan penjelasan dari data ini (lihat lib/ai/ringkasUang.ts).

export type JenisRingkasan = "week" | "month";

const NAMA_BULAN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const selisihHari = (a: string, b: string) =>
  Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86_400_000);

export type Periode = {
  jenis: JenisRingkasan;
  period: string;
  dari: string;
  sampai: string;
  label: string;
  selesai: boolean;
  hariBerjalan: number;
  hariTotal: number;
  sebelumDari: string;
  sebelumSampai: string;
};

/** Periode yang diringkas: minggu (Senin–Minggu, key = tanggal Senin) atau bulan (key = 'YYYY-MM'). Null kalau key-nya nggak valid. */
export function periodeRingkasan(jenis: JenisRingkasan, period: string, today: string, mulai = 1): Periode | null {
  if (jenis === "week") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(period) || Number.isNaN(Date.parse(period)) || period > today) return null;
    const dari = period;
    const sampai = addDays(dari, 6);
    const akhir = today < sampai ? today : sampai;
    return {
      jenis, period, dari, sampai, label: `${tglSingkat(dari)} – ${tglSingkat(sampai)}`, selesai: today > sampai,
      hariBerjalan: selisihHari(dari, akhir) + 1, hariTotal: 7, sebelumDari: addDays(dari, -7), sebelumSampai: addDays(dari, -1),
    };
  }
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period) || period > bulanDari(today, mulai)) return null;
  const total = hariSiklus(period, mulai);
  const berjalan = bulanDari(today, mulai) === period;
  const prev = geserBulan(period, -1);
  return {
    jenis, period, dari: awalSiklus(period, mulai), sampai: akhirSiklus(period, mulai), label: mulai > 1 ? labelSiklus(period, mulai) : `${NAMA_BULAN[+period.slice(5, 7) - 1]} ${period.slice(0, 4)}`,
    selesai: !berjalan, hariBerjalan: berjalan ? hariKe(period, today, mulai) : total, hariTotal: total,
    sebelumDari: awalSiklus(prev, mulai), sebelumSampai: akhirSiklus(prev, mulai),
  };
}

export type KatRingkas = { id: number; name: string; icon: string; tetap: boolean; mingguan: boolean };
export type TxRingkas = TxHitung & { catatan: string | null };
export type PosRingkasan = {
  name: string;
  fixed: boolean;
  weekly: boolean;
  spent_in_period: number;
  spent_previous_period: number;
  month_budget: number | null;
  month_spent: number;
  month_left: number | null;
  month_percent: number | null;
  status: "ok" | "close" | "over" | "no budget";
  /** pos tetap: sudah dibayar penuh bulan ini? */
  paid_in_full: boolean | null;
  week_budget: number | null;
  week_spent: number | null;
  week_left: number | null;
};

export type DataRingkasan = {
  period: { type: JenisRingkasan; label: string; from: string; to: string; finished: boolean; days_elapsed: number; days_total: number; days_left_in_month: number | null };
  totals: { income: number; spent: number; spent_previous_period: number; entries: number; days_with_entries: number; spent_on_paylater: number; set_aside_for_goals: number };
  pos: PosRingkasan[];
  unbudgeted_spent: number;
  biggest: { note: string; amount: number; pos: string; date: string }[];
};

export function susunDataRingkasan(i: {
  periode: Periode;
  today: string;
  kategori: KatRingkas[];
  txs: TxRingkas[];
  budgetRows: BudgetRow[];
  paylaterIds: Set<number>;
  setoranGoal: { tanggal: string; jumlah: number }[];
  /** tanggal mulai siklus bulan (1 = bulan kalender) */
  mulai?: number;
}): DataRingkasan {
  const mulai = i.mulai ?? 1;
  const p = i.periode;
  const diPeriode = (t: TxHitung, dari: string, sampai: string) => t.tanggal >= dari && t.tanggal <= sampai;
  const keluar = i.txs.filter((t) => t.jenis === "expense");
  const sekarang = keluar.filter((t) => diPeriode(t, p.dari, p.sampai));
  const sebelum = keluar.filter((t) => diPeriode(t, p.sebelumDari, p.sebelumSampai));
  const jml = (arr: TxHitung[]) => arr.reduce((a, t) => a + t.jumlah, 0);

  // Budget yang berlaku di bulan acuan: bulan periode (minggu: bulan di akhir minggu yang sudah lewat)
  const akhirEfektif = i.today < p.sampai ? i.today : p.sampai;
  const bulanAcuan = bulanDari(akhirEfektif, mulai);
  const budget = budgetEfektif(i.budgetRows, bulanAcuan);
  const keluarBulan = keluar.filter((t) => bulanDari(t.tanggal, mulai) === bulanAcuan);
  const hariBulan = hariSiklus(bulanAcuan, mulai);

  const pos: PosRingkasan[] = [];
  for (const k of i.kategori) {
    const b = budget.get(k.id)?.jumlah ?? null;
    const pakaiPeriode = jml(sekarang.filter((t) => t.kategoriId === k.id));
    const pakaiSebelum = jml(sebelum.filter((t) => t.kategoriId === k.id));
    const pakaiBulan = jml(keluarBulan.filter((t) => t.kategoriId === k.id));
    if (b == null && pakaiPeriode === 0 && pakaiSebelum === 0) continue;
    const status: PosRingkasan["status"] = b == null ? "no budget" : pakaiBulan > b ? "over" : !k.tetap && pakaiBulan >= b * 0.8 ? "close" : "ok";
    const jatahMinggu = b != null && k.mingguan && p.jenis === "week" ? Math.ceil((b * 7) / hariBulan / 1000) * 1000 : null;
    pos.push({
      name: k.name,
      fixed: k.tetap,
      weekly: k.mingguan,
      spent_in_period: pakaiPeriode,
      spent_previous_period: pakaiSebelum,
      month_budget: b,
      month_spent: pakaiBulan,
      month_left: b == null ? null : b - pakaiBulan,
      month_percent: b == null ? null : Math.round((pakaiBulan / b) * 100),
      status,
      paid_in_full: k.tetap && b != null ? pakaiBulan >= b : null,
      week_budget: jatahMinggu,
      week_spent: jatahMinggu != null ? pakaiPeriode : null,
      week_left: jatahMinggu != null ? jatahMinggu - pakaiPeriode : null,
    });
  }

  const namaPos = (id: number | null) => i.kategori.find((k) => k.id === id)?.name ?? "Uncategorized";
  const adaBudget = new Set(i.kategori.filter((k) => budget.has(k.id)).map((k) => k.id));
  const tanpaBudget = jml(keluarBulan.filter((t) => t.kategoriId == null || !adaBudget.has(t.kategoriId)));

  return {
    period: {
      type: p.jenis, label: p.label, from: p.dari, to: p.sampai, finished: p.selesai, days_elapsed: p.hariBerjalan, days_total: p.hariTotal,
      days_left_in_month: bulanDari(i.today, mulai) === bulanAcuan ? hariBulan - hariKe(bulanAcuan, i.today, mulai) + 1 : null,
    },
    totals: {
      income: jml(i.txs.filter((t) => t.jenis === "income" && diPeriode(t, p.dari, p.sampai))),
      spent: jml(sekarang),
      spent_previous_period: jml(sebelum),
      entries: sekarang.length,
      days_with_entries: new Set(sekarang.map((t) => t.tanggal)).size,
      spent_on_paylater: jml(sekarang.filter((t) => i.paylaterIds.has(t.akunId))),
      set_aside_for_goals: i.setoranGoal.filter((e) => e.tanggal >= p.dari && e.tanggal <= p.sampai && e.jumlah > 0).reduce((a, e) => a + e.jumlah, 0),
    },
    pos,
    unbudgeted_spent: tanpaBudget,
    biggest: [...sekarang]
      .sort((a, z) => z.jumlah - a.jumlah)
      .slice(0, 5)
      .map((t) => ({ note: t.catatan ?? "", amount: t.jumlah, pos: namaPos(t.kategoriId), date: t.tanggal })),
  };
}
