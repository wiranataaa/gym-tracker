import type { Fungsi } from "./metode.ts";
import { budgetEfektif, hitungPos, type BudgetBulan, type PosBudget, type TotalPos } from "./budget.ts";
import { ambilMulai, goalDenganTerkumpul, listAkun, listBudgetRows, listKategori, semuaTx, type Akun, type Goal, type Kategori, type Tx } from "./db.ts";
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
};

export async function ambilKeadaan(today: string, bulan = today.slice(0, 7)): Promise<Keadaan> {
  const [akun, kategori, txs, goals, mulai, budgetRows] = await Promise.all([listAkun(), listKategori(), semuaTx(), goalDenganTerkumpul(), ambilMulai(), listBudgetRows()]);
  const saldo = hitungSaldo(akun.map((a) => ({ id: a.id, name: a.name, kind: a.kind, openingIdr: a.openingIdr })), txs);
  const kekayaan = ringkasKekayaan(saldo);
  const budget = budgetEfektif(budgetRows, bulan);
  const { pos, total } = hitungPos(
    kategori.filter((c) => c.kind === "expense").map((c) => ({ id: c.id, name: c.name, icon: c.icon, tetap: c.tetap, mingguan: c.mingguan })),
    budget,
    txs,
    bulan,
    today,
  );
  return {
    akun,
    kategori,
    txs,
    saldo,
    kekayaan,
    goals,
    bulan: ringkasBulan(txs, bulan, today),
    bebas: uangBebas(kekayaan, goals),
    perluPerBulan: totalPerBulan(goals, today),
    rataTabungan: rataTabunganBulanan(txs, today),
    perFungsi: totalPerFungsi(saldo, new Map(akun.map((a) => [a.id, a.fungsi]))),
    mulai,
    budget,
    pos,
    totalPos: total,
  };
}
