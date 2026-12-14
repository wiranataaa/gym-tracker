import { geserBulan, hariDalamBulan, type SaldoAkun } from "./hitung.ts";

// Tagihan paylater. Murni kode, tanpa database.
//
// Satu paylater punya "kewajiban" (obligations) yang jatuh tempo di tanggal tertentu:
//  - belanja biasa            -> satu kewajiban penuh di tanggal jatuh tempo pertama setelah belanja
//  - belanja/utang dicicil    -> N kewajiban (satu per bulan) dari sebuah rencana cicilan
// Pembayaran (transfer ke paylater) melunasi kewajiban dari yang paling dulu jatuh tempo (FIFO).
// Sisa kewajiban dihitung ulang dari riwayat tiap kali, jadi hapus/ubah transaksi otomatis ikut benar.
// Utang yang tercatat tapi nggak punya jadwal (mis. saldo awal) dianggap jatuh tempo di tanggal berikutnya.

const pad = (n: number) => String(n).padStart(2, "0");

const selisihHari = (a: string, b: string) =>
  Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86_400_000);

const tanggalDi = (bulan: string, hari: number) => `${bulan}-${pad(Math.min(hari, hariDalamBulan(bulan)))}`;

/** Tanggal jatuh tempo berikutnya, hari ini dihitung. Tanggal 29-31 di bulan pendek jatuh di hari terakhir bulan itu. */
export function jatuhTempoBerikut(hari: number, dari: string): string {
  const ini = tanggalDi(dari.slice(0, 7), hari);
  return ini >= dari ? ini : tanggalDi(geserBulan(dari.slice(0, 7), 1), hari);
}

/** Tanggal jatuh tempo pertama SESUDAH tanggal ini (belanja di hari jatuh tempo masuk tagihan bulan depan). */
export function jatuhTempoSetelah(hari: number, tanggal: string): string {
  const ini = tanggalDi(tanggal.slice(0, 7), hari);
  return ini > tanggal ? ini : tanggalDi(geserBulan(tanggal.slice(0, 7), 1), hari);
}

export type RencanaCicilan = {
  id: number;
  akunId: number;
  /** belanja yang dicicil; null = cicilan lama yang diinput manual (jumlah = sisa yang belum dibayar) */
  txId: number | null;
  catatan: string;
  /** hanya dipakai kalau txId null; kalau ada txId, jumlah transaksinya yang dipakai */
  total: number;
  bulan: number;
  /** jatuh tempo cicilan pertama (hari-dalam-bulannya dipakai untuk bulan-bulan berikutnya) */
  jatuhTempoPertama: string;
  /** tanggal rencana dibuat (cicilan lama: pembayaran sebelum tanggal ini nggak dihitung) */
  dibuat: string;
};

export type TxTagihan = { id: number; tanggal: string; jenis: "expense" | "income" | "transfer"; jumlah: number; akunId: number; keAkunId: number | null };

/** Pecah total ke N bulan; sisa pembulatan masuk cicilan terakhir. */
export function pecahCicilan(total: number, bulan: number): number[] {
  const dasar = Math.floor(total / bulan);
  return Array.from({ length: bulan }, (_, i) => (i === bulan - 1 ? total - dasar * (bulan - 1) : dasar));
}

type Entri = { due: string; sisa: number; dibuat: string; label: string; rencanaId: number | null; urut: number };

export type BarisTagihan = { label: string; jumlah: number };
export type Tagihan = { akunId: number; nama: string; jatuhTempo: string; hariLagi: number; jumlah: number; rincian: BarisTagihan[] };
export type GrupTagihan = { jatuhTempo: string; hariLagi: number; total: number; item: Tagihan[] };
export type InfoCicilan = { rencanaId: number; akunId: number; akunNama: string; catatan: string; sisaBulan: number; sisaJumlah: number; perBulan: number; berikut: string; lama: boolean };

export type RingkasTagihan = {
  grup: GrupTagihan[];
  /** paylater yang masih ada hutang tapi tanggal jatuh temponya belum diatur */
  tanpaTanggal: { akunId: number; nama: string; jumlah: number }[];
  /** semua hutang paylater (jadwal cicilan sampai lunas + sisanya) */
  total: number;
  cicilan: InfoCicilan[];
  /** jadwal cicilan lebih besar dari hutang yang tercatat (saldo paylater diatur lebih rendah) */
  tidakCocok: { akunId: number; nama: string; kelebihan: number }[];
};

type Masukan = {
  saldo: SaldoAkun[];
  tanggalJatuhTempo: Map<number, number | null>;
  txs: TxTagihan[];
  rencana: RencanaCicilan[];
  today: string;
};

type Peristiwa = { tgl: string; tahap: 0 | 1; urut: number; tambah?: Entri[]; bayar?: number };

function hitungAkun(a: SaldoAkun, hari: number | null, txs: TxTagihan[], rencana: RencanaCicilan[], today: string) {
  const peristiwa: Peristiwa[] = [];
  let nomor = 0;
  const idTxRencana = new Set(rencana.filter((r) => r.txId != null).map((r) => r.txId));

  for (const r of rencana) {
    let total = r.total;
    let dibuat = r.dibuat;
    if (r.txId != null) {
      const tx = txs.find((t) => t.id === r.txId);
      if (!tx) continue; // belanjanya sudah dihapus / belum disimpan
      total = tx.jumlah;
      dibuat = tx.tanggal;
    }
    const bagian = pecahCicilan(total, r.bulan);
    const dasar = r.jatuhTempoPertama.slice(0, 7);
    const hariTarget = +r.jatuhTempoPertama.slice(8, 10);
    const entri = bagian.map((jml, i): Entri => ({ due: tanggalDi(geserBulan(dasar, i), hariTarget), sisa: jml, dibuat, label: r.bulan > 1 ? `${r.catatan || "Installment"} ${i + 1}/${r.bulan}` : r.catatan || "Purchase", rencanaId: r.id, urut: nomor }));
    peristiwa.push({ tgl: dibuat, tahap: 0, urut: nomor++, tambah: entri });
  }

  if (hari) {
    for (const t of txs) {
      if (t.jenis !== "expense" || t.akunId !== a.id || idTxRencana.has(t.id)) continue;
      peristiwa.push({ tgl: t.tanggal, tahap: 0, urut: nomor++, tambah: [{ due: jatuhTempoSetelah(hari, t.tanggal), sisa: t.jumlah, dibuat: t.tanggal, label: "Purchases", rencanaId: null, urut: nomor }] });
    }
  }
  for (const t of txs) {
    if (t.jenis === "transfer" && t.keAkunId === a.id) peristiwa.push({ tgl: t.tanggal, tahap: 1, urut: nomor++, bayar: t.jumlah });
  }

  peristiwa.sort((x, y) => (x.tgl < y.tgl ? -1 : x.tgl > y.tgl ? 1 : x.tahap - y.tahap || x.urut - y.urut));
  let terbuka: Entri[] = [];
  for (const p of peristiwa) {
    if (p.tambah) terbuka.push(...p.tambah);
    else if (p.bayar) {
      let sisaBayar = p.bayar;
      terbuka.sort((x, y) => (x.due < y.due ? -1 : x.due > y.due ? 1 : x.dibuat < y.dibuat ? -1 : x.dibuat > y.dibuat ? 1 : x.urut - y.urut));
      for (const e of terbuka) {
        if (sisaBayar <= 0) break;
        const pakai = Math.min(e.sisa, sisaBayar);
        e.sisa -= pakai;
        sisaBayar -= pakai;
      }
      terbuka = terbuka.filter((e) => e.sisa > 0);
    }
  }

  terbuka.sort((x, y) => (x.due < y.due ? -1 : x.due > y.due ? 1 : x.urut - y.urut));
  // jadwal nggak boleh lebih besar dari hutang yang tercatat: potong dari yang paling akhir
  let jumlah = terbuka.reduce((t, e) => t + e.sisa, 0);
  let kelebihan = 0;
  if (jumlah > a.saldo) {
    kelebihan = jumlah - Math.max(0, a.saldo);
    let lebih = kelebihan;
    for (let i = terbuka.length - 1; i >= 0 && lebih > 0; i--) {
      const potong = Math.min(terbuka[i].sisa, lebih);
      terbuka[i] = { ...terbuka[i], sisa: terbuka[i].sisa - potong };
      lebih -= potong;
    }
    terbuka = terbuka.filter((e) => e.sisa > 0);
    jumlah = terbuka.reduce((t, e) => t + e.sisa, 0);
  }
  const lain = Math.max(0, a.saldo - jumlah);
  return { terbuka, lain, kelebihan };
}

export function hitungTagihan({ saldo, tanggalJatuhTempo, txs, rencana, today }: Masukan): RingkasTagihan {
  const item: Tagihan[] = [];
  const tanpaTanggal: RingkasTagihan["tanpaTanggal"] = [];
  const cicilan: InfoCicilan[] = [];
  const tidakCocok: RingkasTagihan["tidakCocok"] = [];
  let total = 0;

  for (const a of saldo) {
    if (a.kind !== "paylater" || a.saldo <= 0) continue;
    total += a.saldo;
    const hari = tanggalJatuhTempo.get(a.id) || null;
    const { terbuka, lain, kelebihan } = hitungAkun(a, hari, txs, rencana.filter((r) => r.akunId === a.id), today);
    if (kelebihan > 0) tidakCocok.push({ akunId: a.id, nama: a.name, kelebihan });

    const perTanggal = new Map<string, BarisTagihan[]>();
    const tambah = (due: string, label: string, jml: number) => perTanggal.set(due, [...(perTanggal.get(due) ?? []), { label, jumlah: jml }]);
    for (const e of terbuka) tambah(e.due, e.label, e.sisa);
    if (lain > 0) {
      if (hari) tambah(jatuhTempoBerikut(hari, today), "Other balance", lain);
      else tanpaTanggal.push({ akunId: a.id, nama: a.name, jumlah: lain });
    }
    for (const [due, rincian] of perTanggal) {
      // beberapa baris dengan label sama (mis. "Purchases") digabung
      const gabung = new Map<string, number>();
      for (const r of rincian) gabung.set(r.label, (gabung.get(r.label) ?? 0) + r.jumlah);
      item.push({
        akunId: a.id,
        nama: a.name,
        jatuhTempo: due,
        hariLagi: selisihHari(today, due),
        jumlah: rincian.reduce((t, r) => t + r.jumlah, 0),
        rincian: [...gabung].map(([label, jumlah]) => ({ label, jumlah })),
      });
    }

    for (const r of rencana.filter((x) => x.akunId === a.id && (x.bulan > 1 || x.txId == null))) {
      const sisa = terbuka.filter((e) => e.rencanaId === r.id);
      if (sisa.length === 0) continue;
      cicilan.push({
        rencanaId: r.id,
        akunId: a.id,
        akunNama: a.name,
        catatan: r.catatan,
        sisaBulan: sisa.length,
        sisaJumlah: sisa.reduce((t, e) => t + e.sisa, 0),
        perBulan: sisa[0].sisa,
        berikut: sisa[0].due,
        lama: r.txId == null,
      });
    }
  }

  const peta = new Map<string, GrupTagihan>();
  for (const t of item) {
    const g = peta.get(t.jatuhTempo) ?? { jatuhTempo: t.jatuhTempo, hariLagi: t.hariLagi, total: 0, item: [] };
    g.total += t.jumlah;
    g.item.push(t);
    peta.set(t.jatuhTempo, g);
  }
  const grup = [...peta.values()].sort((a, b) => (a.jatuhTempo < b.jatuhTempo ? -1 : 1));
  return { grup, tanpaTanggal, total, cicilan, tidakCocok };
}

/** Hari-hari sebelum jatuh tempo ketika bot mengingatkan. */
export const HARI_PENGINGAT = [3, 1, 0];

/** Tagihan terdekat satu paylater: semua yang jatuh tempo di tanggal paling awal (termasuk yang sudah lewat). */
export function tagihanTerdekat(r: RingkasTagihan, akunId: number): Tagihan | null {
  let terbaik: Tagihan | null = null;
  for (const g of r.grup) for (const t of g.item) if (t.akunId === akunId && (!terbaik || t.jatuhTempo < terbaik.jatuhTempo)) terbaik = t;
  return terbaik;
}
