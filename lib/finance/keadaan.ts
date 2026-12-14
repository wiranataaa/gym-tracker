import type { Fungsi } from "./metode.ts";
import { budgetEfektif, hitungPos, type BudgetBulan, type PosBudget, type TotalPos } from "./budget.ts";
import { ambilJatuhTempo, ambilKasFloat, listCicilan, ambilMulai, goalDenganTerkumpul, listAkun, listBudgetRows, listKategori, semuaTx, type Akun, type Goal, type Kategori, type Tx } from "./db.ts";
import { hitungTagihan, type RencanaCicilan, type RingkasTagihan } from "./tagihan.ts";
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
  /** tanggal jatuh tempo tiap paylater */
  jatuhTempo: Map<number, number | null>;
  /** tagihan paylater yang akan datang, per tanggal jatuh tempo */
  tagihan: RingkasTagihan;
  rencana: RencanaCicilan[];
};

export async function ambilKeadaan(today: string, bulan = today.slice(0, 7)): Promise<Keadaan> {
  const [akun, kategori, txs, goals, mulai, budgetRows, kasFloat, jatuhTempo, rencana] = await Promise.all([listAkun(), listKategori(), semuaTx(), goalDenganTerkumpul(), ambilMulai(), listBudgetRows(), ambilKasFloat(), ambilJatuhTempo(), listCicilan()]);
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
    kasFloat,
    jatuhTempo,
    rencana,
    tagihan: hitungTagihan({ saldo, tanggalJatuhTempo: jatuhTempo, txs, rencana, today }),
  };
}
