import { bulanDari, type TxHitung } from "./hitung.ts";

// Pemasukan per sumber dan jatah tabungan goal di satu siklus bulan. Murni kode (bukan AI).

export const POLA_GAJI = /salary|gaji|payroll/i;

export type KatPemasukan = { id: number; name: string; icon: string; kind: "expense" | "income" };
export type SumberPemasukan = { nama: string; icon: string; jumlah: number; perkiraan: boolean };

/**
 * Pemasukan di siklus `bulan`, dikelompokkan per sumber (kategori income).
 * Gaji bulanan yang diharapkan hanya dihitung kalau `pakaiPerkiraan` (siklus berjalan/depan) dan sebesar
 * kekurangannya dari gaji yang sudah tercatat, jadi pemasukan lain (mis. jualan) tidak "menutupi" gaji yang belum masuk.
 */
export function sumberPemasukan(txs: TxHitung[], kategori: KatPemasukan[], bulan: string, mulai: number, gajiBiasa: number | null, pakaiPerkiraan: boolean): { sumber: SumberPemasukan[]; tercatat: number; perkiraan: number; total: number } {
  const per = new Map<number | null, number>();
  for (const t of txs) {
    if (t.jenis !== "income" || bulanDari(t.tanggal, mulai) !== bulan) continue;
    per.set(t.kategoriId, (per.get(t.kategoriId) ?? 0) + t.jumlah);
  }
  const sumber: SumberPemasukan[] = [];
  let gajiTercatat = 0;
  for (const [id, jumlah] of per) {
    const k = id == null ? null : kategori.find((c) => c.id === id);
    const nama = k?.name ?? "Other income";
    if (k && POLA_GAJI.test(k.name)) gajiTercatat += jumlah;
    sumber.push({ nama, icon: k?.icon ?? "➕", jumlah, perkiraan: false });
  }
  sumber.sort((a, b) => b.jumlah - a.jumlah);
  const tercatat = sumber.reduce((t, s) => t + s.jumlah, 0);
  let perkiraan = 0;
  if (pakaiPerkiraan && gajiBiasa && gajiBiasa > gajiTercatat) {
    perkiraan = gajiBiasa - gajiTercatat;
    const gaji = kategori.find((c) => c.kind === "income" && POLA_GAJI.test(c.name));
    sumber.unshift({ nama: gaji?.name ?? "Salary", icon: gaji?.icon ?? "💰", jumlah: perkiraan, perkiraan: true });
  }
  return { sumber, tercatat, perkiraan, total: tercatat + perkiraan };
}

export type GoalRencana = { id: number; name: string; icon: string; isDone: boolean; bulanan: number | null };
export type EntriGoalHitung = { goalId: number; jumlah: number; tanggal: string };
export type TabunganItem = { goalId: number; nama: string; icon: string; bulanan: number; disetor: number; alokasi: number; sisaDisetor: number };
export type Tabungan = { items: TabunganItem[]; totalBulanan: number; totalDisetor: number; totalAlokasi: number; totalSisaDisetor: number; /** semua setoran dikurangi pemakaian di siklus ini, semua goal */ totalBersih: number; /** rincian totalBersih per goal (yang tidak nol) */ bersih: { goalId: number; nama: string; jumlah: number }[] };

/**
 * Jatah tiap goal di siklus ini = rencana bulanan, atau yang sudah disetor kalau lebih besar
 * (setoran tanpa rencana pun mengurangi uang yang belum dijatah). Dihitung sekali, tidak dobel.
 * `pertama`: siklus pertama menampung semua setoran sebelum tanggal mulainya (mis. yang dicatat sebelum pencatatan resmi dimulai).
 */
export function hitungTabungan(goals: GoalRencana[], entri: EntriGoalHitung[], awal: string, akhir: string, pertama: boolean): Tabungan {
  const dari = pertama ? "0000-01-01" : awal;
  const items: TabunganItem[] = [];
  for (const g of goals) {
    if (g.isDone) continue;
    const bulanan = g.bulanan ?? 0;
    const disetor = entri.filter((e) => e.goalId === g.id && e.tanggal >= dari && e.tanggal <= akhir && e.jumlah > 0).reduce((t, e) => t + e.jumlah, 0);
    const alokasi = Math.max(bulanan, disetor);
    if (alokasi <= 0) continue;
    items.push({ goalId: g.id, nama: g.name, icon: g.icon, bulanan, disetor, alokasi, sisaDisetor: Math.max(0, alokasi - disetor) });
  }
  const jum = (f: (i: TabunganItem) => number) => items.reduce((t, i) => t + f(i), 0);
  const totalBersih = entri.filter((e) => e.tanggal >= dari && e.tanggal <= akhir).reduce((t, e) => t + e.jumlah, 0);
  const bersih = goals
    .map((g) => ({ goalId: g.id, nama: g.name, jumlah: entri.filter((e) => e.goalId === g.id && e.tanggal >= dari && e.tanggal <= akhir).reduce((t, e) => t + e.jumlah, 0) }))
    .filter((b) => b.jumlah !== 0);
  return { totalBersih, bersih, items, totalBulanan: jum((i) => i.bulanan), totalDisetor: jum((i) => i.disetor), totalAlokasi: jum((i) => i.alokasi), totalSisaDisetor: jum((i) => i.sisaDisetor) };
}

/**
 * Sisa pemasukan bulan ini: berkurang hanya oleh uang yang benar-benar keluar
 * (pengeluaran tercatat) atau benar-benar disisihkan ke goal. Budget dan rencana goal belum mengurangi apa-apa.
 */
export function sisaPemasukan(total: number, pengeluaran: number, disisihkan: number): { total: number; pengeluaran: number; disisihkan: number; sisa: number } {
  return { total, pengeluaran, disisihkan, sisa: total - pengeluaran - disisihkan };
}
