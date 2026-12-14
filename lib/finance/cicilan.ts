import { aturCicilanTx, ambilJatuhTempo } from "./db.ts";
import { jatuhTempoSetelah } from "./tagihan.ts";

/**
 * Cicilkan belanja paylater ke N bulan (1 = bayar penuh, rencana dihapus).
 * Balas teks error kalau gagal, null kalau berhasil. Dipakai bot dan web.
 */
export async function pasangCicilan(tx: { id: number; jenis: string; akunId: number; tanggal: string; catatan: string | null }, bulan: number): Promise<string | null> {
  if (tx.jenis !== "expense") return "Only purchases can be split into installments.";
  const hari = (await ambilJatuhTempo()).get(tx.akunId);
  if (!hari) return "I need the due date of that paylater first (Money → Accounts → Set), then add the installments to the entry.";
  try {
    await aturCicilanTx(tx.id, tx.akunId, bulan, jatuhTempoSetelah(hari, tx.tanggal), tx.catatan ?? "");
  } catch {
    return "Installments need one more setup step: run the 021_money_cicilan.sql file in Supabase (Claude Code will walk you through it).";
  }
  return null;
}
