import type { Fungsi } from "./metode.ts";
import { hitungTabungan, sumberPemasukan, type Tabungan } from "./alokasi.ts";
import { budgetEfektif, hitungPos, tautanTagihan, type BudgetBulan, type PosBudget, type TotalPos } from "./budget.ts";
import { ambilJatuhTempo, ambilKasFloat, listCicilan, listEntri, ambilPengaturan, goalDenganTerkumpul, listAkun, listBudgetRows, listKategori, semuaTx, type Akun, type Goal, type Kategori, type Tx } from "./db.ts";
import { hitungTagihan, type RencanaCicilan, type RingkasTagihan } from "./tagihan.ts";
import { akhirSiklus, awalSiklus, bulanDari, labelSiklus, hariKe } from "./hitung.ts";
import {
  hitungSaldo, rataTabunganBulanan, ringkasBulan, ringkasKekayaan, totalPerBulan, totalPerFungsi, uangBebas,
  type GoalHitung, type Kekayaan, type RingkasBulan, type SaldoAkun,
} from "./hitung.ts";

// Satu pembacaan lengkap keadaan keuangan, dipakai halaman Money dan bot.

export type Keadaan = {
  akun: Akun[];
  kategori: Kategori[];
  txs: Tx[];
  saldo: SaldoAkun[];
  kekayaan: Kekayaan;
  goals: (Goal & GoalHitung)[];
  bulan: RingkasBulan;
  bebas: number;
  /** total setoran per bulan yang dibutuhkan semua goal berdeadline */
  perluPerBulan: number;
  rataTabungan: number | null;
  perFungsi: Record<Fungsi, number>;
  /** tanggal mulai pencatatan (null = nggak diatur) */
  mulai: string | null;
  /** budget yang berlaku untuk bulan yang dilihat, per pos */
  budget: Map<number, BudgetBulan>;
  pos: PosBudget[];
  totalPos: TotalPos;
  /** target uang cash yang dipegang per bulan (null = belum diatur) */
  kasFloat: number | null;
  /** siklus bulan yang dilihat (mengikuti tanggal gajian kalau diatur) */
  siklus: { mulai: number; bulan: string; awal: string; akhir: string; label: string; berjalan: boolean };
  /** gaji bulanan yang diharapkan (pengaturan) */
  gajiBulanan: number | null;
  /** jatah tiap goal di siklus ini (rencana bulanan atau yang sudah disetor) */
  tabungan: Tabungan;
  /** pemasukan siklus ini per sumber (+ gaji yang diharapkan kalau belum masuk) */
  pemasukan: ReturnType<typeof sumberPemasukan>;
  /** tanggal jatuh tempo tiap paylater */
  jatuhTempo: Map<number, number | null>;
  /** tagihan paylater yang akan datang, per tanggal jatuh tempo */
  tagihan: RingkasTagihan;
  rencana: RencanaCicilan[];
};

/** Sebelum pencatatan dimulai, "hari ini" untuk perhitungan siklus dianggap hari pertama pencatatan. */
export const hariAcuan = (today: string, mulaiPencatatan: string | null) => (mulaiPencatatan && today < mulaiPencatatan ? mulaiPencatatan : today);

/** Siklus bulan yang sedang berjalan (atau yang akan dimulai pertama kali). */
export async function bulanBerjalan(today: string): Promise<{ bulan: string; mulai: number }> {
  const p = await ambilPengaturan();
  return { bulan: bulanDari(hariAcuan(today, p.mulaiPencatatan), p.mulaiSiklus), mulai: p.mulaiSiklus };
}

/** bulan = siklus yang dilihat ("YYYY-MM" bulan awalnya); kalau kosong dipakai siklus berjalan. tanggalAcuan = ambil siklus yang memuat tanggal itu. */
export async function ambilKeadaan(today: string, bulanPilih?: string, tanggalAcuan?: string): Promise<Keadaan> {
  const [akun, kategori, txs, goals, pengaturan, budgetRows, kasFloat, jatuhTempo, rencana, entriGoal] = await Promise.all([listAkun(), listKategori(), semuaTx(), goalDenganTerkumpul(), ambilPengaturan(), listBudgetRows(), ambilKasFloat(), ambilJatuhTempo(), listCicilan(), listEntri()]);
  const mulai = pengaturan.mulaiPencatatan;
  const siklusMulai = pengaturan.mulaiSiklus;
  const acuan = hariAcuan(today, mulai);
  const bulan = bulanPilih ?? bulanDari(tanggalAcuan ?? acuan, siklusMulai);
  const saldo = hitungSaldo(akun.map((a) => ({ id: a.id, name: a.name, kind: a.kind, openingIdr: a.openingIdr })), txs);
  const kekayaan = ringkasKekayaan(saldo);
  const budget = budgetEfektif(budgetRows, bulan);
  const { pos, total } = hitungPos(
    kategori.filter((c) => c.kind === "expense").map((c) => ({ id: c.id, name: c.name, icon: c.icon, tetap: c.tetap, mingguan: c.mingguan })),
    budget,
    txs,
    bulan,
    acuan,
    siklusMulai,
    tautanTagihan(kategori.filter((c) => c.kind === "expense"), akun),
  );
  return {
    akun,
    kategori,
    txs,
    saldo,
    kekayaan,
    goals,
    bulan: ringkasBulan(txs, bulan, acuan, siklusMulai),
    bebas: uangBebas(kekayaan, goals),
    perluPerBulan: totalPerBulan(goals, today),
    rataTabungan: rataTabunganBulanan(txs, acuan, 3, siklusMulai),
    perFungsi: totalPerFungsi(saldo, new Map(akun.map((a) => [a.id, a.fungsi]))),
    mulai,
    budget,
    pos,
    totalPos: total,
    kasFloat,
    siklus: { mulai: siklusMulai, bulan, awal: awalSiklus(bulan, siklusMulai), akhir: akhirSiklus(bulan, siklusMulai), label: labelSiklus(bulan, siklusMulai), berjalan: bulanDari(acuan, siklusMulai) === bulan && hariKe(bulan, acuan, siklusMulai) > 0 },
    gajiBulanan: pengaturan.gajiBulanan,
    // tanpa rencana per goal: uang disisihkan sendiri lewat halaman Goals
    tabungan: hitungTabungan(goals.map((g) => ({ ...g, bulanan: null })), entriGoal, awalSiklus(bulan, siklusMulai), akhirSiklus(bulan, siklusMulai), mulai != null && bulanDari(mulai, siklusMulai) === bulan),
    pemasukan: sumberPemasukan(txs, kategori, bulan, siklusMulai, pengaturan.gajiBulanan, bulan >= bulanDari(acuan, siklusMulai)),
    jatuhTempo,
    rencana,
    tagihan: hitungTagihan({ saldo, tanggalJatuhTempo: jatuhTempo, txs, rencana, today }),
  };
}
