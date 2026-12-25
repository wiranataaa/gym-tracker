import { addDays } from "../time.ts";
import type { Fungsi } from "./metode.ts";

// Semua angka keuangan dihitung di sini (bukan AI). Murni kode.

export type AkunHitung = { id: number; name: string; kind: "bank" | "paylater" | "cash"; openingIdr: number };
export type TxHitung = {
  id?: number;
  tanggal: string;
  jenis: "expense" | "income" | "transfer";
  jumlah: number;
  akunId: number;
  keAkunId: number | null;
  kategoriId: number | null;
};

/** Perubahan saldo akun dari satu transaksi (positif = uang masuk ke akun itu). */
export function efekAkun(tx: TxHitung, akunId: number): number {
  if (tx.jenis === "income") return tx.akunId === akunId ? tx.jumlah : 0;
  if (tx.jenis === "expense") return tx.akunId === akunId ? -tx.jumlah : 0;
  return (tx.keAkunId === akunId ? tx.jumlah : 0) - (tx.akunId === akunId ? tx.jumlah : 0);
}

export type SaldoAkun = { id: number; name: string; kind: AkunHitung["kind"]; saldo: number };

/**
 * Bank/cash: saldo = awal + masuk - keluar. Paylater: nilai = utang yang masih harus dibayar
 * (utang awal + belanja - pelunasan), jadi belanja di paylater menaikkan utang, bayar menurunkannya.
 */
export function hitungSaldo(akun: AkunHitung[], txs: TxHitung[]): SaldoAkun[] {
  return akun.map((a) => {
    const delta = txs.reduce((s, t) => s + efekAkun(t, a.id), 0);
    const saldo = a.kind === "paylater" ? a.openingIdr - delta : a.openingIdr + delta;
    return { id: a.id, name: a.name, kind: a.kind, saldo };
  });
}

export type Kekayaan = { uang: number; utang: number; bersih: number };

export function ringkasKekayaan(saldo: SaldoAkun[]): Kekayaan {
  const uang = saldo.filter((s) => s.kind !== "paylater").reduce((a, s) => a + s.saldo, 0);
  const utang = saldo.filter((s) => s.kind === "paylater").reduce((a, s) => a + Math.max(0, s.saldo), 0);
  return { uang, utang, bersih: uang - utang };
}

/** Saldo awal baru supaya saldo yang tampil jadi `target` (dipakai waktu Nata isi saldo sebenarnya). */
export function openingUntukTarget(akun: AkunHitung, txs: TxHitung[], target: number): number {
  const delta = txs.reduce((s, t) => s + efekAkun(t, akun.id), 0);
  return akun.kind === "paylater" ? target + delta : target - delta;
}

/** Total saldo per fungsi rekening (daily / savings / emergency / other). Paylater nggak dihitung (itu utang). */
export function totalPerFungsi(saldo: SaldoAkun[], fungsi: Map<number, Fungsi>): Record<Fungsi, number> {
  const out: Record<Fungsi, number> = { daily: 0, savings: 0, emergency: 0, other: 0 };
  for (const s of saldo) if (s.kind !== "paylater") out[fungsi.get(s.id) ?? "other"] += s.saldo;
  return out;
}

// ---------- Ringkasan bulan ----------

/** Jumlah hari dalam bulan "YYYY-MM". */
export function hariDalamBulan(bulan: string): number {
  const y = +bulan.slice(0, 4);
  const m = +bulan.slice(5, 7);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function geserBulan(bulan: string, n: number): string {
  const t = new Date(Date.UTC(+bulan.slice(0, 4), +bulan.slice(5, 7) - 1 + n, 1));
  return t.toISOString().slice(0, 7);
}

// ---------- Siklus bulan ----------
// "Bulan" budget bisa dimulai di tanggal gajian. Siklus diberi nama bulan tempat ia DIMULAI:
// dengan mulai = 25, siklus "2026-12" berjalan 25 Des 2026 sampai 24 Jan 2027. mulai = 1 = bulan kalender biasa.

const pad2 = (n: number) => String(n).padStart(2, "0");
const selisihTgl = (a: string, b: string) =>
  Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86_400_000);

/** Tanggal pertama siklus "YYYY-MM". */
export function awalSiklus(bulan: string, mulai = 1): string {
  return `${bulan}-${pad2(Math.min(mulai, hariDalamBulan(bulan)))}`;
}

/** Tanggal terakhir siklus "YYYY-MM" (sehari sebelum siklus berikutnya dimulai). */
export function akhirSiklus(bulan: string, mulai = 1): string {
  return addDays(awalSiklus(geserBulan(bulan, 1), mulai), -1);
}

/** Jumlah hari dalam siklus. */
export function hariSiklus(bulan: string, mulai = 1): number {
  return selisihTgl(awalSiklus(bulan, mulai), akhirSiklus(bulan, mulai)) + 1;
}

/** Siklus yang memuat tanggal ini ("YYYY-MM" bulan tempat siklus dimulai). */
export function bulanDari(tanggal: string, mulai = 1): string {
  const bulan = tanggal.slice(0, 7);
  if (mulai <= 1) return bulan;
  return tanggal >= awalSiklus(bulan, mulai) ? bulan : geserBulan(bulan, -1);
}

/** Hari ke berapa (mulai dari 1) tanggal ini di dalam siklus; dibatasi 0..jumlah hari. */
export function hariKe(bulan: string, today: string, mulai = 1): number {
  return Math.max(0, Math.min(hariSiklus(bulan, mulai), selisihTgl(awalSiklus(bulan, mulai), today) + 1));
}

const NAMA = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const NAMA_PANJANG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "December 2026" untuk bulan kalender, "25 Dec – 24 Jan" untuk siklus gajian. */
export function labelSiklus(bulan: string, mulai = 1): string {
  if (mulai <= 1) return `${NAMA_PANJANG[+bulan.slice(5, 7) - 1]} ${bulan.slice(0, 4)}`;
  const a = awalSiklus(bulan, mulai);
  const z = akhirSiklus(bulan, mulai);
  const f = (t: string) => `${+t.slice(8, 10)} ${NAMA[+t.slice(5, 7) - 1]}`;
  return `${f(a)} – ${f(z)}${a.slice(0, 4) !== z.slice(0, 4) ? ` ${z.slice(0, 4)}` : ""}`;
}

export type RingkasBulan = {
  bulan: string;
  masuk: number;
  keluar: number;
  sisa: number;
  /** persen pemasukan yang masih tersisa (0 kalau belum ada pemasukan) */
  persenSisa: number;
  rataPerHari: number;
  /** perkiraan total pengeluaran akhir bulan (hanya bulan berjalan) */
  proyeksiKeluar: number | null;
  perKategori: { kategoriId: number | null; jumlah: number; persen: number }[];
  hariAdaCatatan: number;
};

export function ringkasBulan(txs: TxHitung[], bulan: string, today: string, mulai = 1): RingkasBulan {
  const di = txs.filter((t) => bulanDari(t.tanggal, mulai) === bulan && t.jenis !== "transfer");
  const masuk = di.filter((t) => t.jenis === "income").reduce((a, t) => a + t.jumlah, 0);
  const keluarList = di.filter((t) => t.jenis === "expense");
  const keluar = keluarList.reduce((a, t) => a + t.jumlah, 0);
  const berjalan = bulanDari(today, mulai) === bulan;
  const hariLewat = berjalan ? hariKe(bulan, today, mulai) : hariSiklus(bulan, mulai);
  const rata = hariLewat > 0 ? keluar / hariLewat : 0;

  const peta = new Map<number | null, number>();
  for (const t of keluarList) peta.set(t.kategoriId, (peta.get(t.kategoriId) ?? 0) + t.jumlah);
  const perKategori = [...peta.entries()]
    .map(([kategoriId, jumlah]) => ({ kategoriId, jumlah, persen: keluar > 0 ? Math.round((jumlah / keluar) * 100) : 0 }))
    .sort((a, b) => b.jumlah - a.jumlah);

  return {
    bulan,
    masuk,
    keluar,
    sisa: masuk - keluar,
    persenSisa: masuk > 0 ? Math.round(((masuk - keluar) / masuk) * 100) : 0,
    rataPerHari: Math.round(rata),
    proyeksiKeluar: berjalan && hariLewat >= 3 ? Math.round(rata * hariSiklus(bulan, mulai)) : null,
    perKategori,
    hariAdaCatatan: new Set(keluarList.map((t) => t.tanggal)).size,
  };
}

/** Total pengeluaran per hari untuk n hari terakhir (termasuk hari tanpa catatan = 0). */
export function pengeluaranHarian(txs: TxHitung[], today: string, n: number): { tanggal: string; jumlah: number }[] {
  const peta = new Map<string, number>();
  for (const t of txs) if (t.jenis === "expense") peta.set(t.tanggal, (peta.get(t.tanggal) ?? 0) + t.jumlah);
  return Array.from({ length: n }, (_, i) => {
    const tanggal = addDays(today, -(n - 1 - i));
    return { tanggal, jumlah: peta.get(tanggal) ?? 0 };
  });
}

export type StatusBudget = "aman" | "hampir" | "lewat";

export function statusBudget(terpakai: number, budget: number): StatusBudget {
  if (terpakai > budget) return "lewat";
  return terpakai >= budget * 0.8 ? "hampir" : "aman";
}

// ---------- Goals ----------

export type GoalHitung = { id: number; name: string; targetIdr: number; deadline: string | null; isDone: boolean; terkumpul: number };

export type ProgresGoal = {
  persen: number;
  sisa: number;
  tercapai: boolean;
  /** sisa bulan sampai deadline (minimal 1); null kalau nggak ada deadline */
  bulanTersisa: number | null;
  perBulan: number | null;
  terlambat: boolean;
};

/** Selisih bulan (pecahan, dibulatkan ke atas ke 1 bulan terdekat) dari hari ini sampai deadline. */
export function bulanSampai(today: string, deadline: string): number {
  const hari = (Date.UTC(+deadline.slice(0, 4), +deadline.slice(5, 7) - 1, +deadline.slice(8, 10)) - Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10))) / 86_400_000;
  return hari / 30.4375;
}

export function progresGoal(g: GoalHitung, today: string): ProgresGoal {
  const sisa = Math.max(0, g.targetIdr - g.terkumpul);
  // Di bawah 10% pakai satu angka desimal supaya setoran kecil ke target besar tetap kelihatan (500rb dari 100jt = 0.5%)
  const mentah = g.targetIdr > 0 ? Math.max(0, Math.min(100, (g.terkumpul / g.targetIdr) * 100)) : 0;
  const persen = mentah < 10 ? Math.floor(mentah * 10) / 10 : Math.floor(mentah);
  const tercapai = g.terkumpul >= g.targetIdr;
  if (!g.deadline || tercapai) return { persen, sisa, tercapai, bulanTersisa: null, perBulan: null, terlambat: false };
  const bulan = bulanSampai(today, g.deadline);
  const terlambat = bulan <= 0;
  const bulanTersisa = Math.max(1, Math.ceil(bulan));
  return { persen, sisa, tercapai, bulanTersisa, perBulan: Math.ceil(sisa / bulanTersisa / 1000) * 1000, terlambat };
}

/** Total yang perlu disisihkan per bulan buat semua goal yang punya deadline dan belum tercapai. */
export function totalPerBulan(goals: GoalHitung[], today: string): number {
  return goals.filter((g) => !g.isDone).reduce((a, g) => a + (progresGoal(g, today).perBulan ?? 0), 0);
}

/** Uang yang benar-benar bebas: total di rekening dikurangi yang sudah dialokasikan ke goal. */
export function uangBebas(kekayaan: Kekayaan, goals: GoalHitung[]): number {
  const dialokasi = goals.filter((g) => !g.isDone).reduce((a, g) => a + Math.max(0, g.terkumpul), 0);
  return kekayaan.bersih - dialokasi;
}

/** Rata-rata sisa (pemasukan - pengeluaran) dari n bulan penuh sebelum bulan ini yang punya pemasukan. */
export function rataTabunganBulanan(txs: TxHitung[], today: string, n = 3, mulai = 1): number | null {
  const bulanIni = bulanDari(today, mulai);
  const sisa: number[] = [];
  for (let i = 1; i <= n; i++) {
    const r = ringkasBulan(txs, geserBulan(bulanIni, -i), today, mulai);
    if (r.masuk > 0) sisa.push(r.sisa);
  }
  return sisa.length ? Math.round(sisa.reduce((a, b) => a + b, 0) / sisa.length) : null;
}
