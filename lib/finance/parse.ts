import { addDays } from "../time.ts";
import type { Metode } from "./metode.ts";
import { cariUang } from "./uang.ts";

// Ubah satu kalimat ("warteg 25rb", "+15jt gaji bca", "tf 1jt bca ke ocbc", "bayar gopay later 500rb")
// jadi transaksi. Murni kode: nggak ada AI, nggak ada database. Hasilnya dikonfirmasi ke Nata di bot.

export type AkunRef = { id: number; name: string; kind: "bank" | "paylater" | "cash"; aliases: string[]; isDefault: boolean };
export type KatRef = { id: number; name: string; kind: "expense" | "income"; keywords: string[] };

export type Jenis = "expense" | "income" | "transfer" | "tabung";

export type HasilParse =
  | {
      ok: true;
      jenis: Jenis;
      jumlah: number;
      tanggal: string;
      /** pengeluaran/transfer: sumber · pemasukan: tujuan · tabung: null */
      akunId: number | null;
      keAkunId: number | null;
      kategoriId: number | null;
      catatan: string;
      /** QRIS / cash / debit kalau disebut di kalimat */
      metode: Metode | null;
      /** true kalau akunnya nggak disebut dan dipakai akun utama */
      akunDitebak: boolean;
      /** belanja paylater yang dicicil N bulan ("3x", "3 bulan"); null = bayar penuh */
      tenor?: number | null;
    }
  | { ok: false; alasan: string };

const KATA_PEMASUKAN = new Set(["gaji", "salary", "income", "bonus", "thr", "pemasukan", "cashback", "refund", "payroll"]);
const KATA_TRANSFER = new Set(["tf", "transfer", "pindah", "pindahin", "move"]);
const KATA_BAYAR = new Set(["bayar", "bayarin", "lunasi", "lunas", "cicil", "pay", "repay", "pelunasan", "bayarkan"]);
const KATA_UMUM_BAYAR = new Set(["tagihan", "paylater", "later", "cicilan", "hutang", "utang", "bill", "pinjaman", "installment", "tunggakan"]);
const KATA_TABUNG = new Set(["nabung", "tabung", "menabung", "save", "saving", "setor"]);
const SATUAN_TENOR = new Set(["x", "bln", "bulan", "kali", "mo", "month", "months"]);
const KATA_CICIL = new Set(["cicil", "cicilan", "installment", "installments", "dicicil"]);
const KATA_KEMARIN = new Set(["kemarin", "kmrn", "yesterday"]);
const KATA_METODE: Record<string, Metode> = { qris: "qris", tunai: "cash", cash: "cash", debit: "debit" };
const KATA_SAMBUNG = new Set(["dari", "from", "pake", "pakai", "via", "lewat", "dengan", "with", "ke", "to", "pakek"]);

const bersih = (s: string) => s.toLowerCase().replace(/[,;:!?]+$/, "").replace(/\.$/, "");

type Tanda = { idx: number; akun: AkunRef; panjang: number };

/** Cari penyebutan akun (alias lebih panjang diutamakan, harus kata utuh). */
function cariAkun(kata: string[], akun: AkunRef[]): Tanda[] {
  const alias: { tokens: string[]; akun: AkunRef }[] = [];
  for (const a of akun) for (const al of [a.name.toLowerCase(), ...a.aliases]) alias.push({ tokens: al.toLowerCase().split(/\s+/).filter(Boolean), akun: a });
  alias.sort((x, y) => y.tokens.length - x.tokens.length);
  const dipakai = new Set<number>();
  const hasil: Tanda[] = [];
  for (let i = 0; i < kata.length; i++) {
    if (dipakai.has(i)) continue;
    for (const al of alias) {
      if (al.tokens.length === 0 || i + al.tokens.length > kata.length) continue;
      if (al.tokens.every((t, k) => kata[i + k] === t && !dipakai.has(i + k))) {
        hasil.push({ idx: i, akun: al.akun, panjang: al.tokens.length });
        for (let k = 0; k < al.tokens.length; k++) dipakai.add(i + k);
        break;
      }
    }
  }
  return hasil;
}

export function tebakKategori(catatan: string, jenis: "expense" | "income", kategori: KatRef[], ingat: Map<string, number>): number | null {
  const norm = catatan.toLowerCase().replace(/\s+/g, " ").trim();
  if (!norm) return null;
  const pernah = ingat.get(norm);
  if (pernah != null) return pernah;
  let terbaik: { id: number; panjang: number } | null = null;
  for (const k of kategori) {
    if (k.kind !== jenis) continue;
    for (const kw of k.keywords) {
      const w = kw.toLowerCase().trim();
      if (!w) continue;
      const cocok = new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(norm);
      if (cocok && (!terbaik || w.length > terbaik.panjang)) terbaik = { id: k.id, panjang: w.length };
    }
  }
  return terbaik?.id ?? null;
}

export type OpsiParse = { akun: AkunRef[]; kategori: KatRef[]; ingat?: Map<string, number>; today: string };

export function parsePesan(teks: string, opsi: OpsiParse): HasilParse {
  const asli = teks.trim().split(/\s+/).filter(Boolean);
  if (asli.length === 0) return { ok: false, alasan: "Empty message" };
  // "+15jt" dan "+ 15jt": tanda plus dilepas dulu tapi diingat
  let plus = false;
  const kata0 = asli.map((t, i) => {
    if (i === 0 && t.startsWith("+")) {
      plus = true;
      return t.slice(1);
    }
    return t;
  });
  const kataAsli = kata0.filter((t) => t !== "");
  const kata = kataAsli.map(bersih);

  const uang = cariUang(kataAsli);
  if (!uang) return { ok: false, alasan: "I couldn’t find an amount. Write it like 25rb, 1,5jt, or 25000." };

  const buang = new Set<number>();
  for (let k = 0; k < uang.panjang; k++) buang.add(uang.mulai + k);

  // Tanggal
  let tanggal = opsi.today;
  kata.forEach((t, i) => {
    if (KATA_KEMARIN.has(t)) {
      tanggal = addDays(opsi.today, -1);
      buang.add(i);
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(t) && t <= opsi.today && t >= addDays(opsi.today, -366)) {
      tanggal = t;
      buang.add(i);
    }
  });

  // Akun
  const akunTanda = cariAkun(kata, opsi.akun);
  for (const a of akunTanda) for (let k = 0; k < a.panjang; k++) buang.add(a.idx + k);
  for (const a of akunTanda) {
    const prev = a.idx - 1;
    if (prev >= 0 && KATA_SAMBUNG.has(kata[prev]) && !buang.has(prev)) buang.add(prev);
  }
  const utama = opsi.akun.find((a) => a.isDefault && a.kind !== "paylater") ?? opsi.akun.find((a) => a.kind === "bank") ?? null;

  let metode: Metode | null = null;
  kata.forEach((t, i) => {
    if (!buang.has(i) && KATA_METODE[t]) {
      metode = KATA_METODE[t];
      buang.add(i);
    }
  });

  // Tenor cicilan, hanya untuk belanja yang disebut pakai paylater: "3x", "3 bulan", "cicil 6x"
  let tenor: number | null = null;
  if (akunTanda.some((a) => a.akun.kind === "paylater")) {
    for (let i = 0; i < kata.length && tenor == null; i++) {
      if (buang.has(i)) continue;
      const m = /^(\d{1,2})(x|bln|bulan|kali|mo|months?)$/.exec(kata[i]);
      if (m) {
        tenor = Number(m[1]);
        buang.add(i);
      } else if (/^\d{1,2}$/.test(kata[i]) && i + 1 < kata.length && !buang.has(i + 1) && SATUAN_TENOR.has(kata[i + 1])) {
        tenor = Number(kata[i]);
        buang.add(i);
        buang.add(i + 1);
      }
    }
    if (tenor != null) {
      kata.forEach((t, i) => {
        if (KATA_CICIL.has(t)) buang.add(i);
      });
      if (tenor < 2 || tenor > 36) tenor = null;
    }
  }

  const sisa = () => kataAsli.filter((_, i) => !buang.has(i));
  const sisaKecil = () => sisa().map(bersih);

  // Nabung ke goal: "nabung macbook 1jt"
  if (kata.some((t, i) => !buang.has(i) && KATA_TABUNG.has(t))) {
    const i = kata.findIndex((t, j) => !buang.has(j) && KATA_TABUNG.has(t));
    buang.add(i);
    return { ok: true, jenis: "tabung", jumlah: uang.idr, tanggal, akunId: null, keAkunId: null, kategoriId: null, catatan: sisa().join(" "), metode: null, akunDitebak: false };
  }

  const sisaTanpaUmum = sisaKecil().filter((t) => !KATA_BAYAR.has(t) && !KATA_UMUM_BAYAR.has(t) && !KATA_TRANSFER.has(t));
  const adaPaylater = akunTanda.some((a) => a.akun.kind === "paylater");

  // Transfer biasa: "tf 1jt bca ke ocbc"
  const katTransfer = kata.findIndex((t, i) => !buang.has(i) && KATA_TRANSFER.has(t));
  // Bayar paylater: "bayar gopay later 500rb [dari bca]" (kata lain selain kata umum berarti ini belanja, bukan pelunasan)
  const bayar = kata.some((t, i) => !buang.has(i) && KATA_BAYAR.has(t));
  const pelunasan = bayar && adaPaylater && sisaTanpaUmum.length === 0;

  if (katTransfer >= 0 || pelunasan) {
    const urut = akunTanda.slice().sort((a, b) => a.idx - b.idx);
    let dari: AkunRef | null = null;
    let ke: AkunRef | null = null;
    // "dari X" / "ke Y" ditentukan oleh kata sambung tepat sebelum nama akun
    for (const a of urut) {
      const sambung = a.idx > 0 ? kata[a.idx - 1] : "";
      if (["dari", "from"].includes(sambung)) dari = a.akun;
      else if (["ke", "to"].includes(sambung)) ke = a.akun;
    }
    const belum = urut.map((a) => a.akun).filter((a) => a !== dari && a !== ke);
    if (pelunasan) {
      ke = ke ?? belum.find((a) => a.kind === "paylater") ?? null;
      dari = dari ?? belum.find((a) => a.kind !== "paylater" && a !== ke) ?? utama;
    } else {
      if (!dari && !ke && belum.length >= 2) [dari, ke] = [belum[0], belum[1]];
      else if (!dari && ke) dari = belum[0] ?? null;
      else if (dari && !ke) ke = belum[0] ?? null;
      else if (!dari && !ke && belum.length === 1) {
        if (belum[0].kind === "paylater") {
          ke = belum[0];
          dari = utama;
        }
      }
    }
    if (!dari || !ke) return { ok: false, alasan: "Which accounts? Example: tf 1jt bca ke ocbc" };
    if (dari.id === ke.id) return { ok: false, alasan: "From and to are the same account." };
    const catatan = sisa().filter((t) => !KATA_TRANSFER.has(bersih(t)) && !KATA_BAYAR.has(bersih(t))).join(" ");
    return { ok: true, jenis: "transfer", jumlah: uang.idr, tanggal, akunId: dari.id, keAkunId: ke.id, kategoriId: null, catatan, metode: null, akunDitebak: false };
  }

  // Pemasukan
  const masuk = plus || kata.some((t, i) => !buang.has(i) && KATA_PEMASUKAN.has(t));
  const akunPakai = akunTanda.find((a) => a.akun.kind !== "paylater")?.akun ?? akunTanda[0]?.akun ?? null;
  const catatan = sisa().join(" ");
  if (masuk) {
    const akun = akunTanda.find((a) => a.akun.kind !== "paylater")?.akun ?? utama;
    if (!akun) return { ok: false, alasan: "No account set up yet." };
    return {
      ok: true,
      jenis: "income",
      jumlah: uang.idr,
      tanggal,
      akunId: akun.id,
      keAkunId: null,
      kategoriId: tebakKategori(catatan, "income", opsi.kategori, opsi.ingat ?? new Map()),
      catatan,
      metode,
      akunDitebak: akunTanda.every((a) => a.akun.kind === "paylater"),
    };
  }

  // Pengeluaran. Bayar cash tanpa menyebut akun = ambil dari dompet cash (kalau ada); akun cash = cara bayar cash.
  const caraBayar = metode as Metode | null;
  const dompet = opsi.akun.find((a) => a.kind === "cash") ?? null;
  const akun = akunPakai ?? (caraBayar === "cash" && dompet ? dompet : utama);
  if (!akun) return { ok: false, alasan: "No account set up yet." };
  return {
    ok: true,
    jenis: "expense",
    jumlah: uang.idr,
    tanggal,
    akunId: akun.id,
    keAkunId: null,
    kategoriId: tebakKategori(catatan, "expense", opsi.kategori, opsi.ingat ?? new Map()),
    catatan,
    metode: caraBayar ?? (akun.kind === "cash" ? "cash" : null),
    akunDitebak: !akunPakai && akun !== dompet,
    tenor: akun.kind === "paylater" ? tenor : null,
  };
}

/** Cari akun dari teks bebas (misal "QRIS GoPay" dari struk). null kalau nggak ada yang cocok. */
export function akunDariTeks(teks: string, akun: AkunRef[]): AkunRef | null {
  const kata = teks.toLowerCase().split(/\s+/).filter(Boolean).map(bersih);
  const t = cariAkun(kata, akun);
  return t[0]?.akun ?? null;
}

/** Normalisasi catatan buat disimpan sebagai "ingatan kategori". */
export function kunciIngatan(catatan: string): string {
  return catatan.toLowerCase().replace(/\s+/g, " ").trim().slice(0, 40);
}
