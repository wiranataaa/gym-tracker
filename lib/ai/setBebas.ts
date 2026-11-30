import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { logUsage } from "./usage.ts";

// Mengubah kalimat bebas ("tadi bench 60 kilo 10 kali 3 set") jadi data set. Cuma dipakai kalau format
// cepat (bench 60x10x3) nggak terbaca. Hasilnya SELALU dikonfirmasi Nata dulu sebelum disimpan.
// Model kecil dan murah (Haiku) cukup untuk tugas sependek ini.

export const MODEL = "claude-haiku-5-5";

const Hasil = z.object({
  jenis: z
    .enum(["set_latihan", "makanan", "lainnya"])
    .describe("set_latihan = a report of one lifting exercise; makanan = a message about food/drink eaten (e.g. 'had 2 slices of pizza', 'tadi makan pizza 2 potong'); lainnya = anything else"),
  gerakan: z.string().describe("Exercise name EXACTLY as one of the EXERCISE LIST entries, or empty string if none matches"),
  beban_kg: z.number().nullable().describe("Weight in kg; 0 for bodyweight exercises; null if not mentioned"),
  reps: z.array(z.number()).describe("Reps per set, one number per set. '3 sets of 10' = [10,10,10]"),
  rpe: z.number().nullable(),
  pemanasan: z.boolean().describe("true if described as a warm-up (pemanasan)"),
});

export type TebakanSet = { gerakan: string; bebanKg: number; reps: number[]; rpe: number | null; pemanasan: boolean };

export type HasilTebakSet = { ok: true; set: TebakanSet } | { ok: false; alasan: "bukan_set" | "makanan" | "tidak_jelas" | "error" };

const SYSTEM = `You read short, casual messages (English or Indonesian) from someone who is lifting weights. First decide the message type: set_latihan (a report of one lifting exercise), makanan (mentions food or drink they ate, e.g. "had 2 slices of pizza", "sarapan nasi uduk"), or lainnya. If set_latihan, turn it into data for one exercise.

Rules:
- Choose the exercise name ONLY from the given EXERCISE LIST (write it exactly). If none matches, leave it empty.
- "kilo", "kg", "kiloan" = kilograms. "3 sets of 10", "3x10", "10 reps 3 sets", "3 set 10 kali" = reps [10,10,10]. "10, 9, 8" = [10,9,8].
- Don't invent anything. If the weight or reps aren't clearly stated, use null/empty.
- If the message is about food or drink, jenis = makanan (fill the other fields loosely). Small talk or questions: jenis = lainnya.`;

export type GerakanDaftar = { nama: string; bodyweight: boolean };

export async function tebakSetBebas(teks: string, daftar: GerakanDaftar[]): Promise<HasilTebakSet> {
  const namaGerakan = daftar.map((d) => d.nama);
  try {
    const client = new Anthropic({ timeout: 20_000, maxRetries: 1 });
    const response = await client.messages.parse({
      model: MODEL,
      max_tokens: 1000,
      system: SYSTEM,
      output_config: { effort: "low", format: zodOutputFormat(Hasil) },
      messages: [{ role: "user", content: `EXERCISE LIST:\n${namaGerakan.map((n) => `- ${n}`).join("\n")}\n\nMESSAGE:\n${teks.slice(0, 300)}` }],
    });
    await logUsage("set_kalimat_bebas", MODEL, response.usage.input_tokens, response.usage.output_tokens);

    const h = response.parsed_output;
    if (!h || response.stop_reason === "refusal") return { ok: false, alasan: "error" };
    if (h.jenis === "makanan") return { ok: false, alasan: "makanan" };
    if (h.jenis !== "set_latihan") return { ok: false, alasan: "bukan_set" };

    // Penjaga kode: gerakan harus ada di daftar, beban dan reps harus masuk akal
    const cocok = daftar.find((d) => d.nama.toLowerCase() === h.gerakan.trim().toLowerCase());
    const reps = h.reps.map((r) => Math.round(r));
    // Gerakan berat badan sendiri (hanging leg raise, dll.) memang nggak punya beban: anggap 0
    const beban = h.beban_kg ?? (cocok?.bodyweight ? 0 : null);
    if (!cocok || beban == null || !(beban >= 0 && beban <= 500)) return { ok: false, alasan: "tidak_jelas" };
    if (reps.length < 1 || reps.length > 10 || reps.some((r) => !(r >= 1 && r <= 100))) return { ok: false, alasan: "tidak_jelas" };
    if (h.rpe != null && !(h.rpe >= 1 && h.rpe <= 10)) return { ok: false, alasan: "tidak_jelas" };

    return { ok: true, set: { gerakan: cocok.nama, bebanKg: beban, reps, rpe: h.rpe, pemanasan: h.pemanasan } };
  } catch (err) {
    console.error("Set guess failed:", err instanceof Anthropic.APIError ? `${err.status} ${err.message}` : String(err));
    return { ok: false, alasan: "error" };
  }
}
