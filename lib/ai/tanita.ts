import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { lengkapiKomposisi, validasiKomposisi, type KomposisiBaca } from "../body/tanitaValid.ts";
import { luruskanTahun, todayWIB } from "../time.ts";
import type { ImageType } from "./nutrition.ts";
import { logUsage } from "./usage.ts";

// Membaca foto/screenshot layar app Tanita RD-953AS. AI cuma MEMBACA angka; penilaian masuk akal
// atau tidak dilakukan kode (lib/body/tanitaValid.ts) dan hasilnya selalu dikonfirmasi dulu.

export const MODEL = "claude-sonnet-5-5";

const Hasil = z.object({
  terbaca: z.boolean().describe("false if this image is not a Tanita body composition result screen"),
  tanggal: z.string().describe("Date at the top of the screen as YYYY-MM-DD, or empty string if none. If no year is shown, use the year of the most recent such date before or on today"),
  jam: z.string().describe("Time in the Time row as HH:MM, or empty string"),
  berat_kg: z.number().nullable(),
  body_fat_pct: z.number().nullable(),
  muscle_mass_kg: z.number().nullable(),
  muscle_score: z.number().nullable(),
  bmi: z.number().nullable(),
  muscle_quality: z.number().nullable(),
  visceral_fat: z.number().nullable(),
  bone_mass_kg: z.number().nullable(),
  body_water_pct: z.number().nullable(),
  bmr_kcal: z.number().nullable(),
  metabolic_age: z.number().nullable(),
  catatan: z.string().describe("Anything doubtful while reading (blurry or cut-off numbers, etc.), in English, or empty string"),
});

export type HasilBacaTanita = { ok: true; data: KomposisiBaca; catatan: string; /** nama angka yang dihitung kode karena tidak terbaca */ dihitung: string[] } | { ok: false; reason: string };

const SYSTEM = `You read a phone screenshot or photo showing a Tanita RD-953AS scale result (the "Body Comp" page in the Tanita app). Your only job is to copy the numbers, not to judge them.

IMPORTANT: this app screen DISPLAYS VALUES SHIFTED ONE ROW DOWN from their labels. Labels are on the left and values on the right, but a label's value appears level with the label BELOW it. So do NOT pair a number with the label on the same row. Correct method: read all VALUES in the right column from top to bottom, then map them in order to this metric list:

1. Time (e.g. 17:52)
2. Weight (kg)
3. Body Fat %
4. Muscle Mass (kg)
5. Muscle Score (small number, often 0)
6. BMI
7. Muscle Quality
8. Visc. Fat Lv (visceral fat)
9. Bone Mass (kg)
10. Body Water %
11. BMR (kcal)
12. Metabolic Age (age)

Units help confirm the order: value 2 ends in kg (weight), 3 in %, 4 in kg, 9 in kg, 10 in %, 11 kcal, 12 age. Different metrics can show the same number (for example BMI 24.0 and metabolic age 24): report each one in its own field. BMI always has one decimal and sits between the muscle score and the muscle quality. The small colored badges (Healthy, Average, etc.) are only ratings, ignore them. If a value truly can't be read, use null; don't guess. If the image isn't a Tanita screen, set terbaca=false.`;

const nilai = (n: number | null): number | null => (n == null || !Number.isFinite(n) ? null : n);

/**
 * Baca layar Tanita. Kalau hasil pertama ada yang kosong atau tidak cocok hitungannya, dibaca sekali lagi
 * lebih teliti. Sisa yang kosong dilengkapi kode kalau bisa dihitung.
 */
export async function bacaTanita(base64: string, mediaType: ImageType, tinggiCm: number): Promise<HasilBacaTanita> {
  const mulai = Date.now();
  const nilaiMasalah = (d: KomposisiBaca) => {
    const v = validasiKomposisi(d, tinggiCm);
    return { ...v, jumlah: v.masalah.length * 10 + Object.values(d).filter((x) => x == null).length };
  };
  let hasil = await bacaSekali(base64, mediaType);
  if (hasil.ok) {
    const v = nilaiMasalah(hasil.data);
    if (v.masalah.length + v.peringatan.length > 0 && Date.now() - mulai < 20_000) {
      const ulang = await bacaSekali(base64, mediaType, [...v.masalah, ...v.peringatan]);
      if (ulang.ok && nilaiMasalah(ulang.data).jumlah < v.jumlah) hasil = ulang;
    }
  }
  if (!hasil.ok) return hasil;
  return { ...hasil, ...lengkapiKomposisi(hasil.data, tinggiCm) };
}

type SekaliBaca = { ok: true; data: KomposisiBaca; catatan: string } | { ok: false; reason: string };

async function bacaSekali(base64: string, mediaType: ImageType, masalah: string[] = []): Promise<SekaliBaca> {
  const today = todayWIB();
  const teliti = masalah.length > 0;
  try {
    const client = new Anthropic(teliti ? { timeout: 30_000, maxRetries: 0 } : { timeout: 25_000, maxRetries: 1 });
    const response = await client.messages.parse({
      model: MODEL,
      max_tokens: 3000,
      system: SYSTEM,
      output_config: { effort: teliti ? "medium" : "low", format: zodOutputFormat(Hasil) },
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: mediaType, data: base64 } },
            {
              type: "text",
              text: `Read the Tanita scale result in this image. Today is ${today}.${teliti ? ` An earlier reading had problems: ${masalah.join(" ")} Read every value again carefully, from top to bottom.` : ""}`,
            },
          ],
        },
      ],
    });
    await logUsage("tanita_foto", MODEL, response.usage.input_tokens, response.usage.output_tokens);

    if (response.stop_reason === "refusal") return { ok: false, reason: "The AI refused this image." };
    if (!response.parsed_output) return { ok: false, reason: "Couldn’t read the AI answer. Try again." };
    const h = response.parsed_output;
    if (!h.terbaca) return { ok: false, reason: "That doesn’t look like a Tanita result screen. Send a screenshot of the Body Comp page." };

    return {
      ok: true,
      catatan: h.catatan,
      data: {
        tanggal: h.tanggal ? luruskanTahun(h.tanggal, today) : h.jam ? today : null,
        jam: h.jam || null,
        beratKg: nilai(h.berat_kg),
        bodyFatPct: nilai(h.body_fat_pct),
        muscleMassKg: nilai(h.muscle_mass_kg),
        muscleScore: nilai(h.muscle_score),
        bmi: nilai(h.bmi),
        muscleQuality: nilai(h.muscle_quality),
        visceralFat: nilai(h.visceral_fat),
        boneMassKg: nilai(h.bone_mass_kg),
        bodyWaterPct: nilai(h.body_water_pct),
        bmrKcal: nilai(h.bmr_kcal),
        metabolicAge: nilai(h.metabolic_age),
      },
    };
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return { ok: false, reason: "The AI hit its request limit. Try again shortly." };
    if (err instanceof Anthropic.APIError) {
      if (/credit|balance/i.test(err.message)) return { ok: false, reason: "Out of Anthropic credit. Top up in the Console." };
      console.error("Tanita API error:", err.status, err.message);
    } else {
      console.error("Tanita error:", err);
    }
    return { ok: false, reason: "The AI had an error. Try again shortly." };
  }
}
