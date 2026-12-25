import { bacaTanita } from "../ai/tanita.ts";
import type { ImageType } from "../ai/nutrition.ts";
import { ambilDraftTanita, buatDraftTanita, hapusDraftTanita, LABEL_KONDISI, simpanKomposisi, tinggiCm, type Kondisi } from "../body/db.ts";
import { validasiKomposisi, type KomposisiBaca } from "../body/tanitaValid.ts";
import type { Keyboard } from "../telegram.ts";
import { fmtKg, tglLengkap } from "../time.ts";
import type { Ctx } from "./handlers.ts";

/** Foto dengan caption yang menyebut kata-kata ini dianggap layar Tanita (bukan makanan). */
export const KATA_TANITA = /tanita|komposisi|body\s*comp|bia\b|fat\s*%/i;

const MAKS_BYTE = 5 * 1024 * 1024;

export function kondisiDariCaption(caption: string | undefined): Kondisi {
  const c = (caption ?? "").toLowerCase();
  if (/\bpagi\b|\bmorning\b/.test(c)) return "pagi_puasa";
  if (/\bsetelah\b|\bhabis\b/.test(c)) return "setelah_olahraga";
  return "sebelum_latihan"; // rencana: timbang di gym sebelum latihan
}

const baris = (label: string, nilai: number | null, satuan = "") => `• ${label}: ${nilai == null ? "—" : `${fmtKg(nilai)}${satuan}`}`;

export function formatKomposisi(d: KomposisiBaca): string[] {
  return [
    baris("Weight", d.beratKg, " kg"),
    baris("Body fat", d.bodyFatPct, "%"),
    baris("Muscle mass", d.muscleMassKg, " kg"),
    baris("Muscle score", d.muscleScore),
    baris("BMI", d.bmi),
    baris("Muscle quality", d.muscleQuality),
    baris("Visceral fat", d.visceralFat),
    baris("Bone mass", d.boneMassKg, " kg"),
    baris("Body water", d.bodyWaterPct, "%"),
    baris("BMR", d.bmrKcal, " kcal"),
    baris("Metabolic age", d.metabolicAge),
  ];
}

export async function handleTanita(ctx: Ctx, fileId: string, caption?: string): Promise<void> {
  await ctx.send("⚖️ Reading the Tanita screen…");
  const file = ctx.downloadPhoto ? await ctx.downloadPhoto(fileId) : null;
  if (!file) {
    await ctx.send("Couldn’t download the photo 😅 Send it again.");
    return;
  }
  if (file.bytes.byteLength > MAKS_BYTE) {
    await ctx.send("That photo is too big (5 MB max). Resend it as a normal photo, not a file.");
    return;
  }

  const tinggi = await tinggiCm();
  const hasil = await bacaTanita(Buffer.from(file.bytes).toString("base64"), file.mime as ImageType, tinggi);
  if (!hasil.ok) {
    await ctx.send(`😅 ${hasil.reason}`);
    return;
  }

  const kondisi = kondisiDariCaption(caption);
  const v = validasiKomposisi(hasil.data, tinggi);
  const id = await buatDraftTanita(hasil.data, kondisi);

  const lines = [
    `⚖️ Tanita reading${hasil.data.tanggal ? ` (${tglLengkap(hasil.data.tanggal)}${hasil.data.jam ? ` ${hasil.data.jam}` : ""})` : ""}`,
    "",
    ...formatKomposisi(hasil.data),
    "",
    `Condition: ${LABEL_KONDISI[kondisi]}. (Different? Resend with 'morning' or 'after' in the caption.)`,
  ];
  if (v.masalah.length > 0) lines.push("", "⚠️ Some numbers look suspicious:", ...v.masalah.map((m) => `• ${m}`), "Send a clearer photo, or fix it in the app (Body tab → Read from photo).");
  if (v.peringatan.length > 0) lines.push("", ...v.peringatan.map((p) => `ℹ️ ${p}`));
  if (hasil.dihitung.length > 0) lines.push("", `ℹ️ Couldn’t read ${hasil.dihitung.join(" and ")}, so I worked it out from the other numbers.`);
  if (hasil.catatan) lines.push("", `Reader note: ${hasil.catatan}`);

  const kb: Keyboard = [
    v.masalah.length > 0
      ? [{ text: "⚠️ Save anyway", data: `tn:s:${id}` }, { text: "❌ Cancel", data: `tn:b:${id}` }]
      : [{ text: "✅ Save", data: `tn:s:${id}` }, { text: "❌ Cancel", data: `tn:b:${id}` }],
  ];
  await ctx.send(lines.join("\n"), kb);
}

/** Tombol "tn:s:{id}" (simpan) dan "tn:b:{id}" (batal). true kalau milik fitur ini. */
export async function callbackTanita(ctx: Ctx, data: string): Promise<boolean> {
  const m = data.match(/^tn:(s|b):(\d+)$/);
  if (!m) return false;
  const id = Number(m[2]);

  const draft = await ambilDraftTanita(id);
  if (!draft) {
    await ctx.send("That reading is gone (maybe already saved or cancelled).");
    return true;
  }
  if (m[1] === "b") {
    await hapusDraftTanita(id);
    await ctx.send("Okay, cancelled. Nothing saved.");
    return true;
  }

  const r = await simpanKomposisi(draft.data, draft.kondisi, "foto_tanita");
  await hapusDraftTanita(id);
  await ctx.send(
    r.duplikat
      ? "A weigh-in at that time is already logged, so it wasn’t saved twice."
      : `✅ Saved: ${fmtKg(draft.data.beratKg ?? 0)} kg, body fat ${draft.data.bodyFatPct != null ? `${fmtKg(draft.data.bodyFatPct)}%` : "—"}. See the chart in the app (Body tab).`,
  );
  return true;
}
