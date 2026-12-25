"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth.ts";
import { bacaStruk } from "@/lib/ai/struk.ts";
import { tautanTagihan } from "@/lib/finance/budget.ts";
import { pasangCicilan } from "@/lib/finance/cicilan.ts";
import { buatTx, hapusFotoUang, ingatanKategori, ingatKategori, listAkun, listKategori } from "@/lib/finance/db.ts";
import { bacaMetode, type Metode } from "@/lib/finance/metode.ts";
import { alokasiStruk, catatanGrup, type ItemStruk } from "@/lib/finance/split.ts";
import { siapkanDariStruk } from "@/lib/finance/struk.ts";
import { bacaRp } from "@/lib/finance/uang.ts";
import { uploadPhoto } from "@/lib/nutrition/db.ts";
import { addDays, todayWIB } from "@/lib/time.ts";

const MAKS_BYTE = 4 * 1024 * 1024;
const TIPE = ["image/jpeg", "image/png", "image/webp"] as const;

export type StrukBaca =
  | {
      ok: true;
      fotoPath: string | null;
      jumlah: number;
      catatan: string;
      toko: string;
      item: ItemStruk[];
      tanggal: string;
      kategoriId: number | null;
      /** null = tidak tertulis di struk, Nata yang memilih */
      akunId: number | null;
      metode: Metode | null;
      metodeTeks: string;
      keyakinan: "rendah" | "sedang" | "tinggi";
    }
  | { ok: false; error: string };

/** Baca foto struk/bukti bayar yang diunggah dari app. Foto disimpan, tapi transaksinya belum dibuat. */
export async function bacaStrukApp(formData: FormData): Promise<StrukBaca> {
  await requireOwner();
  const file = formData.get("foto");
  if (!(file instanceof File)) return { ok: false, error: "Pick a photo first." };
  if (!(TIPE as readonly string[]).includes(file.type)) return { ok: false, error: "Use a JPG, PNG, or WebP image." };
  if (file.size > MAKS_BYTE) return { ok: false, error: "Photo is too big (4 MB max)." };

  const today = todayWIB();
  const [akun, kategori, ingat] = await Promise.all([listAkun(), listKategori(), ingatanKategori()]);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = file.type as (typeof TIPE)[number];
  const [path, hasil] = await Promise.all([
    uploadPhoto(bytes, mime).catch((e) => {
      console.error("Receipt upload failed:", String(e));
      return null;
    }),
    bacaStruk(Buffer.from(bytes).toString("base64"), mime, kategori.filter((c) => c.kind === "expense").map((c) => ({ name: c.name, hint: c.hint }))),
  ]);
  if (!hasil.ok) {
    if (path) await hapusFotoUang(path);
    return { ok: false, error: hasil.reason };
  }
  const isian = siapkanDariStruk(hasil.data, { akun, kategori, ingat, today });
  if (!isian) {
    if (path) await hapusFotoUang(path);
    return { ok: false, error: hasil.data.ada_transaksi ? "I couldn’t read the total. Try a clearer photo, or type it in the form below." : "That doesn’t look like a receipt or payment proof." };
  }
  // Semua barang satu pos: pos itu jadi pilihan utama (lebih tepat dari tebakan keseluruhan)
  const grup = isian.item.length > 0 ? alokasiStruk(isian.item, isian.jumlah).grup : [];
  const kategoriId = grup.length === 1 && grup[0].kategoriId != null ? grup[0].kategoriId : isian.kategoriId;
  return { ok: true, fotoPath: path, jumlah: isian.jumlah, catatan: isian.catatan, toko: isian.toko, item: isian.item, tanggal: isian.tanggal, kategoriId, akunId: isian.akunDikenali ? isian.akunId : null, metode: isian.metode, metodeTeks: isian.metodeTeks, keyakinan: hasil.data.keyakinan };
}

export type ItemSimpan = ItemStruk & { diubah?: boolean };
export type StrukSimpan = { fotoPath: string | null; jumlah: string; catatan: string; toko: string; item: ItemSimpan[] | null; tanggal: string; kategoriId: number | null; akunId: number; metode: Metode | null; bulan?: number };

/** Simpan struk yang sudah dicek (dan mungkin dikoreksi) di app. */
export async function simpanStrukApp(input: StrukSimpan): Promise<{ ok: true; entri: number } | { ok: false; error: string }> {
  await requireOwner();
  const jumlah = bacaRp(input.jumlah ?? "");
  if (jumlah == null) return { ok: false, error: "Check the amount (example: 87.500 or 87,5rb)" };
  const today = todayWIB();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.tanggal) || input.tanggal > today || input.tanggal < addDays(today, -400)) return { ok: false, error: "Check the date" };
  const [akun, kategori] = await Promise.all([listAkun(), listKategori()]);
  if (!akun.some((a) => a.id === input.akunId)) return { ok: false, error: "Pick which account you paid from" };
  if (input.kategoriId != null && !kategori.some((c) => c.id === input.kategoriId && c.kind === "expense")) return { ok: false, error: "Invalid category" };
  const metode = input.metode == null ? null : bacaMetode(input.metode);
  if (input.metode != null && !metode) return { ok: false, error: "Invalid payment method" };
  const foto = input.fotoPath && /^\d{4}\/\d{2}\/[0-9a-f-]+\.(jpg|png|webp)$/.test(input.fotoPath) ? input.fotoPath : null;

  const catatan = (input.catatan ?? "").trim().slice(0, 120);
  const toko = (input.toko ?? "").trim().slice(0, 40);
  const sumber = akun.find((a) => a.id === input.akunId)!;
  const pl = sumber.kind === "paylater";
  // Pos tagihan paylater: disimpan sebagai pembayaran tagihan (transfer), bukan belanja baru
  const tagihanPos = tautanTagihan(kategori.filter((c) => c.kind === "expense"), akun);
  const ERR_TAGIHAN = "Pay a paylater bill from a bank or cash account";
  const simpanSatu = async (kategoriId: number | null, jml: number, cat: string): Promise<void> => {
    const tagihan = kategoriId == null ? undefined : akun.find((a) => a.id === tagihanPos.get(kategoriId));
    if (tagihan) {
      await buatTx({ tanggal: input.tanggal, jenis: "transfer", jumlah: jml, akunId: sumber.id, keAkunId: tagihan.id, catatan: cat || `${tagihan.name} bill`, sumber: "foto", fotoPath: foto });
      return;
    }
    const tx = await buatTx({ tanggal: input.tanggal, jenis: "expense", jumlah: jml, akunId: sumber.id, kategoriId, catatan: cat, metode, sumber: "foto", fotoPath: foto });
    if (tenor > 1) gagal ||= (await pasangCicilan(tx, tenor)) ?? "";
  };
  const tenor = pl && Number.isInteger(input.bulan) && (input.bulan ?? 1) >= 1 && (input.bulan ?? 1) <= 36 ? (input.bulan as number) : 1;
  let gagal = "";

  // Struk campur: dipisah per pos. Pembagian (termasuk pajak) dihitung ulang di server, bukan dari angka kiriman browser.
  if (input.item && input.item.length > 0) {
    if (!Array.isArray(input.item) || input.item.length > 60) return { ok: false, error: "Too many items" };
    const items: ItemSimpan[] = [];
    for (const i of input.item) {
      const harga = Math.round(Number(i.harga));
      if (!i.nama || !Number.isFinite(harga) || harga <= 0 || harga > 1_000_000_000) return { ok: false, error: "Check the item prices" };
      if (i.kategoriId != null && !kategori.some((c) => c.id === i.kategoriId && c.kind === "expense")) return { ok: false, error: "Invalid category on an item" };
      items.push({ nama: String(i.nama).slice(0, 40), harga, kategoriId: i.kategoriId ?? null, diubah: !!i.diubah });
    }
    const split = alokasiStruk(items, jumlah);
    if (pl && split.grup.length >= 2 && split.grup.some((x) => x.kategoriId != null && tagihanPos.has(x.kategoriId))) return { ok: false, error: ERR_TAGIHAN };
    for (const i of items) if (i.diubah && i.kategoriId) await ingatKategori(i.nama, i.kategoriId);
    if (split.grup.length >= 2) {
      for (const g of split.grup) await simpanSatu(g.kategoriId, g.jumlah, catatanGrup(toko, g));
      revalidatePath("/uang/overview");
      revalidatePath("/uang/harian");
      revalidatePath("/uang/budget");
      revalidatePath("/uang/income");
      revalidatePath("/uang/rekening");
      if (gagal) return { ok: false, error: `Saved, but not as installments. ${gagal}` };
      return { ok: true, entri: split.grup.length };
    }
  }

  const bayarTagihan = input.kategoriId != null && tagihanPos.has(input.kategoriId);
  if (pl && bayarTagihan) return { ok: false, error: ERR_TAGIHAN };
  await simpanSatu(input.kategoriId, jumlah, catatan);
  if (input.kategoriId && catatan && !bayarTagihan) await ingatKategori(catatan, input.kategoriId);
  revalidatePath("/uang/overview");
  revalidatePath("/uang/harian");
  revalidatePath("/uang/budget");
  revalidatePath("/uang/income");
  revalidatePath("/uang/rekening");
  if (gagal) return { ok: false, error: `Saved, but not as installments. ${gagal}` };
  return { ok: true, entri: 1 };
}

/** Batal sebelum disimpan: hapus fotonya dari penyimpanan. */
export async function batalStrukApp(fotoPath: string | null): Promise<void> {
  await requireOwner();
  if (fotoPath) await hapusFotoUang(fotoPath);
}
