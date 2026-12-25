"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth.ts";
import { bacaTanita } from "@/lib/ai/tanita.ts";
import { listMeasurements, simpanKomposisi, tinggiCm, type Kondisi } from "@/lib/body/db.ts";
import { validasiKomposisi, type KomposisiBaca } from "@/lib/body/tanitaValid.ts";
import { fmtKg, tglLengkap, todayWIB } from "@/lib/time.ts";

const MAKS_BYTE = 4 * 1024 * 1024;
const TIPE = ["image/jpeg", "image/png", "image/webp"] as const;
const KONDISI_VALID: Kondisi[] = ["sebelum_latihan", "pagi_puasa", "setelah_olahraga", "setelah_makan", "lainnya"];

export type HasilBacaApp = { ok: true; data: KomposisiBaca; catatan: string; dihitung: string[]; tinggiCm: number } | { ok: false; error: string };

/** Baca foto layar Tanita yang diunggah dari app. Belum menyimpan apa pun. */
export async function bacaTanitaApp(formData: FormData): Promise<HasilBacaApp> {
  await requireOwner();
  const file = formData.get("foto");
  if (!(file instanceof File)) return { ok: false, error: "Pick a photo first." };
  if (!(TIPE as readonly string[]).includes(file.type)) return { ok: false, error: "Use a JPG, PNG, or WebP image." };
  if (file.size > MAKS_BYTE) return { ok: false, error: "Photo is too big (4 MB max)." };

  const bytes = Buffer.from(await file.arrayBuffer());
  const tinggi = await tinggiCm();
  const hasil = await bacaTanita(bytes.toString("base64"), file.type as (typeof TIPE)[number], tinggi);
  if (!hasil.ok) return { ok: false, error: hasil.reason };

  return { ok: true, data: hasil.data, catatan: hasil.catatan, dihitung: hasil.dihitung, tinggiCm: tinggi };
}

/** Simpan hasil yang sudah dicek (dan mungkin dikoreksi) di app. Masalah serius menahan penyimpanan. */
export async function simpanTanitaApp(input: { data: KomposisiBaca; kondisi: Kondisi }): Promise<{ ok: true; pesan: string } | { ok: false; error: string }> {
  await requireOwner();
  if (!KONDISI_VALID.includes(input.kondisi)) return { ok: false, error: "Invalid weigh-in condition" };
  const v = validasiKomposisi(input.data, await tinggiCm());
  if (v.masalah.length > 0) return { ok: false, error: v.masalah.join(" ") };

  const r = await simpanKomposisi(input.data, input.kondisi, "foto_tanita");
  for (const p of ["/badan", "/gym"]) revalidatePath(p);
  const tgl = tglLengkap(todayWIB(new Date(r.measuredAt)));
  if (r.duplikat) return { ok: true, pesan: `A weigh-in at that time (${tgl}) is already logged, so it wasn’t saved twice.` };
  const terbaru = (await listMeasurements(1))[0]?.id === r.id;
  return { ok: true, pesan: `Saved ${fmtKg(input.data.beratKg ?? 0)} kg for ${tgl}.${terbaru ? "" : " You have a newer weigh-in, so your latest weight stays the same."}` };
}
