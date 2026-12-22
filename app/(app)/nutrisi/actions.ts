"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth.ts";
import { estimateFromPhoto, estimateFromText } from "@/lib/ai/nutrition.ts";
import { PORTION_FACTORS } from "@/lib/nutrition/calc.ts";
import { batalSuplemen, catatSuplemen, getSuplemen, hitungHariIni, ubahSuplemen } from "@/lib/suplemen/db.ts";
import { todayWIB } from "@/lib/time.ts";
import {
  addFavoriteFromMeal,
  createDraft,
  deleteFavorite,
  deleteMeal,
  logFavorite,
  removePhoto,
  setFactor,
  setStatus,
  uploadPhoto,
} from "@/lib/nutrition/db.ts";

type Result = { ok: true } | { ok: false; error: string };

const refresh = () => revalidatePath("/nutrisi");
const validId = (n: number) => Number.isInteger(n) && n > 0;

export async function simpanMakan(id: number): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid data" };
  await setStatus(id, "tersimpan");
  refresh();
  return { ok: true };
}

export async function ubahPorsi(id: number, factor: number): Promise<Result> {
  await requireOwner();
  if (!validId(id) || !(PORTION_FACTORS as readonly number[]).includes(factor)) return { ok: false, error: "Invalid portion" };
  await setFactor(id, factor);
  refresh();
  return { ok: true };
}

export async function hapusMakan(id: number): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid data" };
  await deleteMeal(id);
  refresh();
  return { ok: true };
}

/** Catat makanan dari teks (lupa difoto). Hasilnya jadi draft di daftar Makan, tinggal Simpan / ubah porsi. */
export async function hitungMakanTeks(teks: string): Promise<Result> {
  await requireOwner();
  const t = (teks ?? "").trim();
  if (t.length < 3) return { ok: false, error: "Type the food first, e.g. 2 slices of pizza" };
  if (t.length > 300) return { ok: false, error: "Too long, shorten it (300 characters max)" };
  const hasil = await estimateFromText(t);
  if (!hasil.ok) return { ok: false, error: hasil.reason };
  if (!hasil.data.ada_makanan || hasil.data.item.length === 0) {
    return { ok: false, error: "That doesn’t look like food. Describe it more clearly." };
  }
  await createDraft({ source: "teks", data: hasil.data, aiModel: hasil.model, date: todayWIB() });
  refresh();
  return { ok: true };
}

const FOTO_MAKS_BYTE = 4 * 1024 * 1024;
const FOTO_TIPE = ["image/jpeg", "image/png", "image/webp"] as const;

/** Catat makanan dari foto yang diunggah di app (sama seperti kirim foto ke bot). Hasilnya jadi draft di daftar Meals. */
export async function hitungMakanFoto(formData: FormData): Promise<Result> {
  await requireOwner();
  const file = formData.get("foto");
  if (!(file instanceof File)) return { ok: false, error: "Pick a photo first." };
  if (!(FOTO_TIPE as readonly string[]).includes(file.type)) return { ok: false, error: "Use a JPG, PNG, or WebP image." };
  if (file.size > FOTO_MAKS_BYTE) return { ok: false, error: "Photo is too big (4 MB max)." };
  const catatan = String(formData.get("catatan") ?? "").trim().slice(0, 500);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = file.type as (typeof FOTO_TIPE)[number];
  const [photoPath, hasil] = await Promise.all([
    uploadPhoto(bytes, mime).catch((e) => {
      console.error("Photo upload failed:", String(e));
      return null;
    }),
    estimateFromPhoto(Buffer.from(bytes).toString("base64"), mime, catatan || undefined),
  ]);

  if (!hasil.ok) {
    await removePhoto(photoPath); // jangan tinggalkan foto yatim di Storage
    return { ok: false, error: hasil.reason };
  }
  if (!hasil.data.ada_makanan || hasil.data.item.length === 0) {
    await removePhoto(photoPath);
    return { ok: false, error: "That doesn’t look like food. Try a clearer photo, or add a short note." };
  }
  await createDraft({ source: "foto", data: hasil.data, photoPath, aiModel: hasil.model, date: todayWIB() });
  refresh();
  return { ok: true };
}

export async function jadikanFavorit(id: number): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid data" };
  const fav = await addFavoriteFromMeal(id);
  if (!fav) return { ok: false, error: "Meal not found" };
  refresh();
  return { ok: true };
}

export async function pakaiFavorit(favId: number): Promise<Result> {
  await requireOwner();
  if (!validId(favId)) return { ok: false, error: "Invalid data" };
  const meal = await logFavorite(favId);
  if (!meal) return { ok: false, error: "Favorite not found" };
  refresh();
  return { ok: true };
}

// ---------- Suplemen ----------

export async function catatSuplemenApp(id: number): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid data" };
  const sup = await getSuplemen(id);
  if (!sup) return { ok: false, error: "Supplement not found" };
  // Cuma yang berkalori (whey) yang boleh beberapa dosis sehari
  if (sup.kcal <= 0 && ((await hitungHariIni(todayWIB())).get(id) ?? 0) > 0) return { ok: false, error: "Already logged today" };
  await catatSuplemen(id, todayWIB());
  refresh();
  return { ok: true };
}

export async function batalSuplemenApp(id: number): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid data" };
  const ok = await batalSuplemen(id, todayWIB());
  refresh();
  return ok ? { ok: true } : { ok: false, error: "Nothing logged today yet" };
}

export async function ubahSuplemenApp(
  id: number,
  patch: { doseDesc: string; kcal: number; proteinG: number; carbsG: number; fatG: number; pengingat: boolean },
): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid data" };
  const { doseDesc, kcal, proteinG, carbsG, fatG, pengingat } = patch;
  const dalam = (n: number, max: number) => Number.isFinite(n) && n >= 0 && n <= max;
  if (!doseDesc.trim() || doseDesc.length > 60) return { ok: false, error: "Serving must be 1-60 characters" };
  if (!dalam(kcal, 1500) || !dalam(proteinG, 200) || !dalam(carbsG, 300) || !dalam(fatG, 150)) return { ok: false, error: "Those nutrition numbers don’t make sense" };
  await ubahSuplemen(id, {
    dose_desc: doseDesc.trim(),
    kcal: Math.round(kcal * 10) / 10,
    protein_g: Math.round(proteinG * 10) / 10,
    carbs_g: Math.round(carbsG * 10) / 10,
    fat_g: Math.round(fatG * 10) / 10,
    pengingat: !!pengingat,
  });
  refresh();
  return { ok: true };
}

export async function hapusFavorit(favId: number): Promise<Result> {
  await requireOwner();
  if (!validId(favId)) return { ok: false, error: "Invalid data" };
  await deleteFavorite(favId);
  refresh();
  return { ok: true };
}
