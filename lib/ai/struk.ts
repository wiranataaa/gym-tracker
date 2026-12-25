import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { todayWIB } from "../time.ts";
import { logUsage } from "./usage.ts";

// Baca struk belanja atau bukti bayar (QRIS, e-wallet, m-banking) dari foto.
// AI cuma MEMBACA angka yang tertulis; nggak boleh menebak. Nata selalu konfirmasi sebelum disimpan.

export const MODEL = "claude-sonnet-5-5";

export const Struk = z.object({
  ada_transaksi: z.boolean().describe("false if the image is not a receipt, payment proof, or invoice"),
  jumlah_rp: z
    .number()
    .describe("The TOTAL actually paid, in whole rupiah, exactly as printed (Indonesian format: Rp 25.000 = 25000, Rp 1.250.500 = 1250500). 0 if you can't read it"),
  toko: z.string().describe("Merchant or recipient name as printed, short. Empty if unknown"),
  tanggal: z.string().describe("Date printed on it as YYYY-MM-DD. If no year is printed, use the most recent such date before or on today. Empty if not visible"),
  kategori: z.string().describe("Best matching category name. Must be exactly one of the allowed names, or empty"),
  metode: z.string().describe("Payment method exactly as printed, keeping the bank or wallet name together with the channel (e.g. \"BCA QRIS\", \"GoPay Later\", \"Cash\", \"Debit BCA\"). Empty if not visible"),
  catatan: z.string().describe("Very short note of what was bought, max 6 words, e.g. 'groceries Indomaret'. Empty if unclear"),
  item: z
    .array(
      z.object({
        nama: z.string().describe("Item name as printed, shortened to at most 30 characters"),
        harga_rp: z.number().describe("Line total of this item in whole rupiah (price x quantity, after any discount printed on that same line), as printed"),
        kategori: z.string().describe("Best matching category for THIS item. Must be exactly one of the allowed names, or empty"),
      }),
    )
    .describe("Every purchased item line on an itemized receipt. Empty array for QRIS screens, transfer proofs, and anything without item lines. At most 40 items."),
  keyakinan: z.enum(["rendah", "sedang", "tinggi"]).describe("confidence in the TOTAL amount: rendah = low, sedang = medium, tinggi = high"),
});

export type StrukData = z.infer<typeof Struk>;

export type StrukResult = { ok: true; data: StrukData } | { ok: false; reason: string };

export type KategoriAi = { name: string; hint?: string };

const system = (kategori: KategoriAi[]) => `You read receipts and payment proofs for one person in Indonesia (rupiah, IDR).

Rules:
- Report only what is printed. Never guess or compute a total yourself: use the line labelled TOTAL / GRAND TOTAL / TOTAL BAYAR / Jumlah / Total Pembayaran. If there is a tax or service line, the total already includes it.
- Indonesian number format uses dots for thousands: "Rp 25.000" is 25000, not 25. Read digits carefully.
- For QRIS/e-wallet/m-banking screens, the paid amount is the transaction amount, not the balance.
- If several totals conflict or the photo is blurry, set confidence to rendah and use the most likely total (0 if truly unreadable).
- Items: list each purchased item line with its own line total. Do NOT list tax (PPN/PB1), service charge, delivery or admin fees, discounts, subtotal, total, payment, or change as items. If there are more than 40 lines, merge the smallest ones into one item named "other items". Classify each item by what it is (for example soap or detergent is a home supply, fruit or snacks for a movie night is fun money), following the category hints.
- Category must be exactly one of these names (the text after the dash only explains it; never include it in your answer): ${kategori.map((c) => (c.hint ? `${c.name} - ${c.hint}` : c.name)).join("; ")}. Leave empty if none fits.
- Write short text, in English (merchant names stay as printed).`;

const client = () => new Anthropic({ timeout: 25_000, maxRetries: 1 });

export type ImageType = "image/jpeg" | "image/png" | "image/webp";

export async function bacaStruk(base64: string, mediaType: ImageType, kategori: KategoriAi[], caption?: string): Promise<StrukResult> {
  try {
    const response = await client().messages.parse({
      model: MODEL,
      max_tokens: 3500,
      system: system(kategori),
      output_config: { effort: "low", format: zodOutputFormat(Struk) },
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: mediaType, data: base64 } },
            { type: "text", text: `Read this receipt or payment proof. Today is ${todayWIB()}.${caption?.trim() ? ` Note from the owner: "${caption.trim().slice(0, 200)}"` : ""}` },
          ],
        },
      ],
    });
    await logUsage("uang_struk", MODEL, response.usage.input_tokens, response.usage.output_tokens);
    if (response.stop_reason === "refusal") return { ok: false, reason: "The AI refused this one. Try another photo." };
    if (response.stop_reason === "max_tokens") return { ok: false, reason: "The AI answer got cut off. Try again." };
    if (!response.parsed_output) return { ok: false, reason: "Couldn’t read the AI answer. Try again." };
    return { ok: true, data: response.parsed_output };
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return { ok: false, reason: "The AI hit its request limit. Try again shortly." };
    if (err instanceof Anthropic.AuthenticationError) return { ok: false, reason: "Problem with the Claude API key (check Vercel)." };
    if (err instanceof Anthropic.APIError) {
      if (/credit|balance/i.test(err.message)) return { ok: false, reason: "Out of Anthropic credit. Top up in the Console." };
      console.error("Claude API error (struk):", err.status, err.message);
    } else {
      console.error("Error AI (struk):", err);
    }
    return { ok: false, reason: "The AI had an error. Try again shortly." };
  }
}
