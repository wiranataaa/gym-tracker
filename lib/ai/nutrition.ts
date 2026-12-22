import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { logUsage } from "./usage.ts";

// Perkiraan kalori/protein dari foto atau teks makanan.
// AI cuma menebak gizi per item; penjumlahan dan progres dihitung kode (lib/nutrition/calc.ts).

export const MODEL = "claude-sonnet-5-5";

const Item = z.object({
  nama: z.string().describe("Food name in English, specific (e.g. 'Grilled chicken thigh'). Local dish names are fine (nasi goreng, rendang)"),
  porsi_g: z.number().describe("Estimated portion weight in grams (cooked / ready to eat)"),
  kcal: z.number().describe("Calories for this item INCLUDING hidden oil, coconut milk, sugar, and sauces"),
  protein_g: z.number(),
  karbo_g: z.number(),
  lemak_g: z.number(),
  catatan: z.string().describe("Short assumption, e.g. 'fried, about 1 tbsp oil'. Empty if not needed"),
});

export const Estimasi = z.object({
  ada_makanan: z.boolean().describe("false if the image/text is not food or drink"),
  ringkasan: z
    .string()
    .describe("SHORT NAME of this meal, max 6 words, no period/sentence. Example: 'Rice + grilled chicken + tempeh', 'Chicken soto + rice'"),
  item: z.array(Item),
  kcal_min: z.number().describe("Reasonable lower bound of total calories"),
  kcal_max: z.number().describe("Reasonable upper bound of total calories"),
  keyakinan: z.enum(["rendah", "sedang", "tinggi"]).describe("confidence: rendah = low, sedang = medium, tinggi = high"),
  pertanyaan: z.string().describe("One short question about portion/ingredients if unsure, otherwise empty"),
});

export type EstimasiData = z.infer<typeof Estimasi>;

export type EstimateResult =
  | { ok: true; data: EstimasiData; model: string; inputTokens: number; outputTokens: number }
  | { ok: false; reason: string };

const SYSTEM = `You are a nutritionist estimating calories and macros from a photo or description of food, for one adult who trains at the gym.

Rules:
- You know Indonesian food: nasi putih/padang/goreng, ayam geprek/bakar/goreng, rendang, soto, gado-gado, pecel, bakso, mie ayam, fried snacks (gorengan), tempeh, tofu, eggs, warteg vegetables, and so on.
- ALWAYS count cooking oil, coconut milk, sugar, sweet soy sauce, sambal, and other hidden sauces. Indonesian food is almost always higher in calories than it looks.
- Break the meal into separate items (rice, protein, vegetables, drink) with weight in grams. Use cooked / ready-to-eat weight.
- Don't invent items that aren't visible or mentioned, except oil/coconut milk/sauce that the dish certainly contains.
- If the portion is unclear, pick the most likely estimate, widen kcal_min and kcal_max, lower the confidence, and fill 'pertanyaan' with one sentence.
- If it isn't food or drink, set ada_makanan=false and leave items empty.
- Write all text in short, casual English. The input may be in Indonesian.`;

const client = () => new Anthropic({ timeout: 25_000, maxRetries: 1 });

async function ask(content: Anthropic.MessageParam["content"], feature: string): Promise<EstimateResult> {
  try {
    const response = await client().messages.parse({
      model: MODEL,
      max_tokens: 4000,
      system: SYSTEM,
      output_config: { effort: "low", format: zodOutputFormat(Estimasi) },
      messages: [{ role: "user", content }],
    });

    const inputTokens = response.usage.input_tokens;
    const outputTokens = response.usage.output_tokens;
    await logUsage(feature, MODEL, inputTokens, outputTokens);

    if (response.stop_reason === "refusal") return { ok: false, reason: "The AI refused this one. Try another photo or text." };
    if (response.stop_reason === "max_tokens") return { ok: false, reason: "The AI answer got cut off. Try again." };
    if (!response.parsed_output) return { ok: false, reason: "Couldn’t read the AI answer. Try again." };

    return { ok: true, data: response.parsed_output, model: MODEL, inputTokens, outputTokens };
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return { ok: false, reason: "The AI hit its request limit. Try again shortly." };
    if (err instanceof Anthropic.AuthenticationError) return { ok: false, reason: "Problem with the Claude API key (check Vercel)." };
    if (err instanceof Anthropic.APIError) {
      // Saldo habis dikembalikan sebagai 400 invalid_request dengan pesan soal credit
      if (/credit|balance/i.test(err.message)) return { ok: false, reason: "Out of Anthropic credit. Top up in the Console." };
      console.error("Claude API error:", err.status, err.message);
      return { ok: false, reason: "The AI had an error. Try again shortly." };
    }
    console.error("Error AI:", err);
    return { ok: false, reason: "The AI had an error. Try again shortly." };
  }
}

export type ImageType = "image/jpeg" | "image/png" | "image/webp";

export async function estimateFromPhoto(base64: string, mediaType: ImageType, caption?: string): Promise<EstimateResult> {
  const text = caption?.trim()
    ? `Estimate the calories and nutrition of the food in this photo. Note from the owner (use it for portions and hidden ingredients, and trust it over a guess from the photo): "${caption.trim().slice(0, 500)}"`
    : "Estimate the calories and nutrition of the food in this photo.";
  return ask(
    [
      { type: "image", source: { type: "base64", media_type: mediaType, data: base64 } },
      { type: "text", text },
    ],
    "nutrisi_foto",
  );
}

export async function estimateFromText(deskripsi: string): Promise<EstimateResult> {
  return ask(`Estimate the calories and nutrition of this meal (one sitting): ${deskripsi.trim().slice(0, 500)}`, "nutrisi_teks");
}
