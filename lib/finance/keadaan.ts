import type { Fungsi } from "./metode.ts";
import { ambilMulai, goalDenganTerkumpul, listAkun, listKategori, semuaTx, type Akun, type Goal, type Kategori, type Tx } from "./db.ts";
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
};

export async function ambilKeadaan(today: string, bulan = today.slice(0, 7)): Promise<Keadaan> {
  const [akun, kategori, txs, goals, mulai] = await Promise.all([listAkun(), listKategori(), semuaTx(), goalDenganTerkumpul(), ambilMulai()]);
  const saldo = hitungSaldo(akun.map((a) => ({ id: a.id, name: a.name, kind: a.kind, openingIdr: a.openingIdr })), txs);
  const kekayaan = ringkasKekayaan(saldo);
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
  };
}
