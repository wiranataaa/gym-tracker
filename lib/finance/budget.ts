import { addDays, isoWeekday } from "../time.ts";
import { bulanDari, hariKe, hariSiklus, statusBudget, type StatusBudget, type TxHitung } from "./hitung.ts";

// Budget per pos per bulan. Murni kode: sisa, per hari, jatah mingguan semua dihitung di sini.

export type BudgetRow = { bulan: string; kategoriId: number; jumlah: number };
export type BudgetBulan = { jumlah: number; dariBulan: string };

/**
 * Budget yang berlaku untuk `bulan`: per pos, angka terbaru dari bulan itu atau sebelumnya.
 * Jadi budget cukup diatur sekali dan terus dipakai sampai Nata menggantinya. Angka 0 = sengaja tanpa budget.
 */
export function budgetEfektif(rows: BudgetRow[], bulan: string): Map<number, BudgetBulan> {
  const terbaik = new Map<number, BudgetRow>();
  for (const r of rows) {
    if (r.bulan > bulan) continue;
    const cur = terbaik.get(r.kategoriId);
    if (!cur || r.bulan > cur.bulan) terbaik.set(r.kategoriId, r);
  }
  const out = new Map<number, BudgetBulan>();
  for (const [id, r] of terbaik) if (r.jumlah > 0) out.set(id, { jumlah: r.jumlah, dariBulan: r.bulan });
  return out;
}

/** Tanggal Senin untuk minggu yang memuat `tanggal` (minggu Senin–Minggu). */
export const awalMinggu = (tanggal: string): string => addDays(tanggal, -(isoWeekday(tanggal) - 1));

export type KatPos = { id: number; name: string; icon: string; tetap: boolean; mingguan: boolean };

export type PosBudget = {
  kategoriId: number;
  nama: string;
  icon: string;
  tetap: boolean;
  budget: number;
  terpakai: number;
  /** budget dikurangi terpakai; negatif = sudah lewat */
  sisa: number;
  persen: number;
  status: StatusBudget;
  /** bulan tempat angka budget ini diatur (beda dengan bulan yang dilihat = terbawa dari bulan lalu) */
  dariBulan: string;
  /** jatah per hari dari sisa sampai akhir bulan (bulan berjalan, pos fleksibel, masih ada sisa) */
  perHari: number | null;
  /** pengeluaran lebih cepat dari irama bulan ini (pos fleksibel, belum lewat) */
  cepat: boolean;
  /** pos tetap yang sudah dibayar penuh */
  lunas: boolean;
  /** jatah dan pemakaian minggu ini (pos mingguan di bulan berjalan) */
  minggu: { dari: string; sampai: string; budget: number; terpakai: number; sisa: number; persen: number } | null;
};

export type TotalPos = {
  totalBudget: number;
  /** pengeluaran di pos yang punya budget */
  terpakai: number;
  sisa: number;
  /** pengeluaran di pos yang belum punya budget */
  tanpaBudget: number;
  jumlahLewat: number;
};

const rapikanNama = (s: string) => s.toLowerCase().replace(/tagihan|bill/g, "").replace(/[^a-z0-9]/g, "");

/**
 * Pos budget yang sebenarnya tagihan paylater (namanya sama dengan akun paylater, mis. "Shopee Paylater"
 * dan "ShopeePayLater"): id pos -> id akun paylater. Pembayaran ke akun itu menandai pos-nya terbayar.
 */
export function tautanTagihan(kat: { id: number; name: string }[], akun: { id: number; name: string; kind: string; aliases?: string[] }[]): Map<number, number> {
  const paylater = akun.filter((a) => a.kind === "paylater").map((a) => ({ id: a.id, nama: [a.name, ...(a.aliases ?? [])].map(rapikanNama) }));
  const out = new Map<number, number>();
  for (const k of kat) {
    const nama = rapikanNama(k.name);
    const cocok = nama ? paylater.find((a) => a.nama.includes(nama)) : undefined;
    if (cocok) out.set(k.id, cocok.id);
  }
  return out;
}

export function terpakaiPerPos(txs: TxHitung[], bulan: string, mulai = 1): Map<number | null, number> {
  const peta = new Map<number | null, number>();
  for (const t of txs) {
    if (t.jenis !== "expense" || bulanDari(t.tanggal, mulai) !== bulan) continue;
    peta.set(t.kategoriId, (peta.get(t.kategoriId) ?? 0) + t.jumlah);
  }
  return peta;
}

export function hitungPos(kat: KatPos[], budget: Map<number, BudgetBulan>, txs: TxHitung[], bulan: string, today: string, mulai = 1, tagihan: Map<number, number> = new Map()): { pos: PosBudget[]; total: TotalPos } {
  const pakai = terpakaiPerPos(txs, bulan, mulai);
  // Pos tagihan paylater: pembayaran (transfer ke akun paylater itu) di siklus ini ikut dihitung sebagai terbayar
  for (const [kategoriId, akunId] of tagihan) {
    const dibayar = txs.filter((t) => t.jenis === "transfer" && t.keAkunId === akunId && bulanDari(t.tanggal, mulai) === bulan).reduce((a, t) => a + t.jumlah, 0);
    if (dibayar > 0 && budget.has(kategoriId)) pakai.set(kategoriId, (pakai.get(kategoriId) ?? 0) + dibayar);
  }
  const berjalan = bulanDari(today, mulai) === bulan;
  const hariBulan = hariSiklus(bulan, mulai);
  const hariLewat = berjalan ? hariKe(bulan, today, mulai) : hariBulan;
  const hariSisa = berjalan ? hariBulan - hariLewat + 1 : 0;
  const dari = awalMinggu(today);
  const sampai = addDays(dari, 6);

  const pos: PosBudget[] = [];
  for (const k of kat) {
    const b = budget.get(k.id);
    if (!b) continue;
    const terpakai = pakai.get(k.id) ?? 0;
    const sisa = b.jumlah - terpakai;
    const status: StatusBudget = k.tetap ? (terpakai > b.jumlah ? "lewat" : "aman") : statusBudget(terpakai, b.jumlah);
    const irama = b.jumlah * (hariLewat / hariBulan);

    let minggu: PosBudget["minggu"] = null;
    if (k.mingguan && berjalan) {
      const jatah = Math.ceil((b.jumlah * 7) / hariBulan / 1000) * 1000;
      const pakaiMinggu = txs.filter((t) => t.jenis === "expense" && t.kategoriId === k.id && t.tanggal >= dari && t.tanggal <= sampai).reduce((a, t) => a + t.jumlah, 0);
      minggu = { dari, sampai, budget: jatah, terpakai: pakaiMinggu, sisa: jatah - pakaiMinggu, persen: jatah > 0 ? Math.round((pakaiMinggu / jatah) * 100) : 0 };
    }

    pos.push({
      kategoriId: k.id,
      nama: k.name,
      icon: k.icon,
      tetap: k.tetap,
      budget: b.jumlah,
      terpakai,
      sisa,
      persen: Math.round((terpakai / b.jumlah) * 100),
      status,
      dariBulan: b.dariBulan,
      perHari: berjalan && !k.tetap && sisa > 0 && hariSisa > 0 ? Math.floor(sisa / hariSisa) : null,
      cepat: berjalan && !k.tetap && status !== "lewat" && terpakai > irama + b.jumlah * 0.1,
      lunas: k.tetap && terpakai >= b.jumlah,
      minggu,
    });
  }

  const adaBudget = new Set(pos.map((p) => p.kategoriId));
  let tanpaBudget = 0;
  for (const [id, jumlah] of pakai) if (id == null || !adaBudget.has(id)) tanpaBudget += jumlah;
  const totalBudget = pos.reduce((a, p) => a + p.budget, 0);
  const terpakai = pos.reduce((a, p) => a + p.terpakai, 0);
  return { pos, total: { totalBudget, terpakai, sisa: totalBudget - terpakai, tanpaBudget, jumlahLewat: pos.filter((p) => p.status === "lewat").length } };
}

export type SisaTabung = { pemasukan: number; dibudget: number; diLuarBudget: number; kelebihan: number; /** yang sudah disisihkan ke goals di siklus ini, per goal */ keGoals: { nama: string; jumlah: number }[]; /** sisa yang belum disisihkan */ sisa: number };

/**
 * Berapa yang bisa ditabung bulan ini kalau budget dipatuhi: pemasukan dikurangi total budget,
 * dikurangi belanja di luar budget, dikurangi belanja yang sudah melewati budget pos-nya, dan dikurangi
 * yang sudah disisihkan ke goals (jadi sisanya adalah yang masih bisa dibagi).
 */
export function sisaUntukTabungan(pemasukan: number, total: TotalPos, pos: { budget: number; terpakai: number }[], keGoals: { nama: string; jumlah: number }[] = []): SisaTabung {
  const kelebihan = pos.reduce((a, p) => a + Math.max(0, p.terpakai - p.budget), 0);
  const disisihkan = keGoals.reduce((a, g) => a + g.jumlah, 0);
  return { pemasukan, dibudget: total.totalBudget, diLuarBudget: total.tanpaBudget, kelebihan, keGoals, sisa: pemasukan - total.totalBudget - total.tanpaBudget - kelebihan - disisihkan };
}
