"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth.ts";
import { bacaStruk } from "@/lib/ai/struk.ts";
import { buatTx, hapusFotoUang, ingatanKategori, ingatKategori, listAkun, listKategori } from "@/lib/finance/db.ts";
import { bacaMetode, type Metode } from "@/lib/finance/metode.ts";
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
      tanggal: string;
      kategoriId: number | null;
      akunId: number;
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
    return { ok: false, error: hasil.data.ada_transaksi ? "I couldn’t read the total. Try a clearer photo, or type it in Quick add." : "That doesn’t look like a receipt or payment proof." };
  }
  return { ok: true, fotoPath: path, jumlah: isian.jumlah, catatan: isian.catatan, tanggal: isian.tanggal, kategoriId: isian.kategoriId, akunId: isian.akunId, metode: isian.metode, metodeTeks: isian.metodeTeks, keyakinan: hasil.data.keyakinan };
}

export type StrukSimpan = { fotoPath: string | null; jumlah: string; catatan: string; tanggal: string; kategoriId: number | null; akunId: number; metode: Metode | null };

/** Simpan struk yang sudah dicek (dan mungkin dikoreksi) di app. */
export async function simpanStrukApp(input: StrukSimpan): Promise<{ ok: true } | { ok: false; error: string }> {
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
  await buatTx({ tanggal: input.tanggal, jenis: "expense", jumlah, akunId: input.akunId, kategoriId: input.kategoriId, catatan, metode, sumber: "foto", fotoPath: foto });
  if (input.kategoriId && catatan) await ingatKategori(catatan, input.kategoriId);
  revalidatePath("/uang");
  revalidatePath("/uang/harian");
  return { ok: true };
}

/** Batal sebelum disimpan: hapus fotonya dari penyimpanan. */
export async function batalStrukApp(fotoPath: string | null): Promise<void> {
  await requireOwner();
  if (fotoPath) await hapusFotoUang(fotoPath);
}
