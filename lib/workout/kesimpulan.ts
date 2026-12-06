import { bacaKesimpulan } from "../ai/summary.ts";
import { dayTotals } from "../nutrition/db.ts";
import { dosisHari } from "../suplemen/db.ts";
import { bacaVisualKesimpulan, type VisualKesimpulan } from "../visual/hitung.ts";
import { getSettings } from "./db.ts";
import { bacaDipakai, catatanBasi, sesiBasi, type Tercatat } from "./kesimpulanCek.ts";

// Data kartu kesimpulan AI (halaman Today, History, dan bot). Kesimpulan TIDAK dibuat otomatis:
// Nata yang minta, setelah makan malam, whey, dan creatine dicatat.

export type KesimpulanView = {
  sessionId: number;
  /** ada set kerja, jadi ada yang bisa disimpulkan */
  bisa: boolean;
  teks: string | null;
  /** angka yang dipakai kesimpulan, siap digambar */
  visual: VisualKesimpulan | null;
  /** terisi kalau catatan sudah berubah sejak kesimpulan dibuat */
  basi: string | null;
  tercatat: Tercatat;
  targetKcal: number;
  targetProteinG: number;
};

export async function ambilKesimpulanView(sessionId: number, tanggal: string, jumlahSet: number): Promise<KesimpulanView> {
  const [tersimpan, total, suplemen, settings] = await Promise.all([bacaKesimpulan(tanggal), dayTotals(tanggal), dosisHari(tanggal), getSettings(tanggal)]);
  const tercatat: Tercatat = { kcal: total.kcal, proteinG: total.proteinG, makan: total.count, suplemen };
  return {
    sessionId,
    bisa: jumlahSet > 0,
    teks: tersimpan?.teks ?? null,
    visual: tersimpan ? bacaVisualKesimpulan(tersimpan.raw) : null,
    basi: tersimpan ? (sesiBasi(tersimpan.raw, sessionId, jumlahSet) ?? catatanBasi(bacaDipakai(tersimpan.raw), tercatat)) : null,
    tercatat,
    targetKcal: settings.target_kcal,
    targetProteinG: settings.target_protein_g,
  };
}
