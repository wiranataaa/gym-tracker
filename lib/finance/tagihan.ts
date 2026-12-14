import { geserBulan, hariDalamBulan, type SaldoAkun } from "./hitung.ts";

// Tagihan paylater. Murni kode.
// Modelnya: yang masih "owed" di sebuah paylater jatuh tempo di tanggal jatuh tempo berikutnya.
// Kalau dibayar (transfer) saldonya turun; belanja baru setelah itu otomatis masuk tagihan bulan berikutnya.

const pad = (n: number) => String(n).padStart(2, "0");

const selisihHari = (a: string, b: string) =>
  Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86_400_000);

/** Tanggal jatuh tempo berikutnya (hari ini dihitung). Tanggal 31 di bulan pendek jatuh di hari terakhir bulan itu. */
export function jatuhTempoBerikut(tanggalJatuhTempo: number, today: string): string {
  const bulan = today.slice(0, 7);
  const di = (b: string) => `${b}-${pad(Math.min(tanggalJatuhTempo, hariDalamBulan(b)))}`;
  const ini = di(bulan);
  return ini >= today ? ini : di(geserBulan(bulan, 1));
}

export type Tagihan = { akunId: number; nama: string; jatuhTempo: string; hariLagi: number; jumlah: number };
export type GrupTagihan = { jatuhTempo: string; hariLagi: number; total: number; item: Tagihan[] };

export type RingkasTagihan = {
  grup: GrupTagihan[];
  /** paylater yang masih ada hutang tapi tanggal jatuh temponya belum diatur */
  tanpaTanggal: { akunId: number; nama: string; jumlah: number }[];
  total: number;
};

export function hitungTagihan(saldo: SaldoAkun[], tanggalJatuhTempo: Map<number, number | null>, today: string): RingkasTagihan {
  const item: Tagihan[] = [];
  const tanpaTanggal: RingkasTagihan["tanpaTanggal"] = [];
  for (const s of saldo) {
    if (s.kind !== "paylater" || s.saldo <= 0) continue;
    const hari = tanggalJatuhTempo.get(s.id);
    if (!hari) {
      tanpaTanggal.push({ akunId: s.id, nama: s.name, jumlah: s.saldo });
      continue;
    }
    const jatuhTempo = jatuhTempoBerikut(hari, today);
    item.push({ akunId: s.id, nama: s.name, jatuhTempo, hariLagi: selisihHari(today, jatuhTempo), jumlah: s.saldo });
  }
  const peta = new Map<string, GrupTagihan>();
  for (const t of item) {
    const g = peta.get(t.jatuhTempo) ?? { jatuhTempo: t.jatuhTempo, hariLagi: t.hariLagi, total: 0, item: [] };
    g.total += t.jumlah;
    g.item.push(t);
    peta.set(t.jatuhTempo, g);
  }
  const grup = [...peta.values()].sort((a, b) => (a.jatuhTempo < b.jatuhTempo ? -1 : 1));
  return { grup, tanpaTanggal, total: item.reduce((a, t) => a + t.jumlah, 0) + tanpaTanggal.reduce((a, t) => a + t.jumlah, 0) };
}

/** Hari-hari sebelum jatuh tempo ketika bot mengingatkan. */
export const HARI_PENGINGAT = [3, 1, 0];
