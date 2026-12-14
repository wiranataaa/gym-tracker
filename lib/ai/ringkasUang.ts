import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { ambilKeadaan } from "../finance/keadaan.ts";
import { ambilPengaturan, bacaRingkasanUang, listBudgetRows, listEntri, simpanRingkasanUang, type RingkasanUang } from "../finance/db.ts";
import { periodeRingkasan, susunDataRingkasan, type DataRingkasan, type JenisRingkasan } from "../finance/ringkasan.ts";
import { fmtRp } from "../finance/uang.ts";
import { logUsage } from "./usage.ts";
import { angkaTidakDikenal } from "./validasi.ts";

// Ringkasan AI Money (mingguan / bulanan). Kode menghitung SEMUA angka (lib/finance/ringkasan.ts);
// AI hanya menuliskan penjelasan, dan teksnya diperiksa supaya nggak ada angka karangan.

export const MODEL = "claude-sonnet-5-5";

const Ringkasan = z.object({
  gambaran: z.string().describe("How the period went overall in 1-2 sentences: total spent versus the previous period, and how budgets look. Use numbers from the data."),
  bagus: z.string().describe("What went well, 1-2 sentences. If nothing stands out, say what was steady."),
  perhatikan: z.array(z.string()).describe("1-3 things to watch, each naming a category and its numbers. If nothing is a concern, one small honest point."),
  saran: z.array(z.string()).describe("1-2 concrete, practical suggestions that follow from the data (not generic money advice)."),
  selanjutnya: z.string().describe("What's ahead, max 2 sentences: for a week, what is left per day or per week in the flexible categories; for a month, what to adjust for next month."),
});
type RingkasanData = z.infer<typeof Ringkasan>;

const system = (jenis: JenisRingkasan) => `You are a friendly money buddy who knows the numbers, writing a ${jenis === "week" ? "weekly" : "monthly"} spending summary for Nata (27, Indonesia, amounts in rupiah). He tracks spending against a budget per category ("pos") and is saving for goals.

Hard rules:
- Use ONLY numbers that appear in DATA. Don't calculate, estimate, or round new numbers. Only mention a difference when it's obvious from two numbers in the data.
- Write rupiah as the full number with commas, like Rp 1,250,000. Never use "jt", "rb", or "k".
- Write casual English, short and direct. Name specific categories and numbers. Never mention data field names or words like "status"; say it naturally ("close to the limit", "over budget").
- Be honest. If a category is over budget or he's spending faster than the month allows, say so plainly with one concrete suggestion. No generic motivation, no guilt.
- "fixed" categories (family support, rent) are commitments, not habits: just say whether they're paid in full or not yet. Never suggest cutting them.
- "weekly" categories (Entertainment) have a weekly allowance in the data: judge them against week_budget when it's there.
- "unbudgeted_spent" is spending in categories without a budget. Mention it only if it's meaningful, and suggest giving that category a budget.
- "set_aside_for_goals" is money he moved into savings goals in that period. Acknowledge it if above 0.
- If entries is 0, say nothing was logged in that period; don't guess spending.
- If "finished" is false the period is still running: use the present tense and talk about what's left. If true, use the past tense and tips are about next time.
- This is spending tracking only. No investment, loan, or tax advice, and no judgments about his income or family.
- Keep every list item to one short sentence.`;

function format(label: string, jenis: JenisRingkasan, k: RingkasanData): string {
  return [
    `🧠 ${jenis === "week" ? "Week" : "Month"} summary · ${label}`,
    "",
    "💬 Overall",
    k.gambaran,
    "",
    "✅ Went well",
    k.bagus,
    "",
    "👀 Keep an eye on",
    ...k.perhatikan.slice(0, 3).map((p) => `• ${p}`),
    "",
    "🔧 Try this",
    ...k.saran.slice(0, 2).map((p) => `• ${p}`),
    "",
    "➡️ What's next",
    k.selanjutnya,
  ].join("\n");
}

/** Rp 1,250,000 (gaya Inggris dari AI) -> Rp 1.250.000, sama seperti angka rupiah di bagian lain app. */
export const rapikanRupiah = (teks: string): string => teks.replace(/Rp\s?(\d{1,3}(?:,\d{3})+)/g, (_, n: string) => fmtRp(Number(n.replace(/,/g, ""))));

/** Cadangan tanpa AI kalau panggilan gagal atau angkanya ketahuan mengarang. Murni dari data. */
export function ringkasanCadangan(d: DataRingkasan): RingkasanData {
  const t = d.totals;
  const lewat = d.pos.filter((p) => p.status === "over");
  const dekat = d.pos.filter((p) => p.status === "close");
  const tetapBelum = d.pos.filter((p) => p.fixed && p.paid_in_full === false);
  const mingguan = d.pos.find((p) => p.week_budget != null);
  const perhatian = [
    ...lewat.map((p) => `${p.name} is over budget: ${fmtRp(p.month_spent)} of ${fmtRp(p.month_budget ?? 0)}.`),
    ...dekat.map((p) => `${p.name} is close to the limit: ${fmtRp(p.month_spent)} of ${fmtRp(p.month_budget ?? 0)}.`),
    ...tetapBelum.map((p) => `${p.name} isn't paid in full yet (${fmtRp(p.month_spent)} of ${fmtRp(p.month_budget ?? 0)}).`),
  ];
  return {
    gambaran:
      t.entries === 0
        ? "Nothing was logged in this period."
        : `Spent ${fmtRp(t.spent)} over ${t.entries} entries${t.spent_previous_period > 0 ? ` (previous period: ${fmtRp(t.spent_previous_period)})` : ""}.`,
    bagus: lewat.length === 0 && t.entries > 0 ? "No category went over its budget." : t.set_aside_for_goals > 0 ? `You set aside ${fmtRp(t.set_aside_for_goals)} for your goals.` : "Logging keeps the picture clear. Keep it up.",
    perhatikan: perhatian.length > 0 ? perhatian.slice(0, 3) : ["No category is close to its limit."],
    saran: [d.unbudgeted_spent > 0 ? `${fmtRp(d.unbudgeted_spent)} went to categories without a budget. Give them one so nothing slips through.` : "Keep logging right after you pay, it takes seconds."],
    selanjutnya: mingguan?.week_left != null ? `${mingguan.name} has ${fmtRp(Math.max(0, mingguan.week_left))} left for the week.` : d.period.finished ? "Budgets carry over to next month until you change them." : "Check the Budget tab for what's left in each category.",
  };
}

async function tanyaAi(data: DataRingkasan, tambahan?: string): Promise<RingkasanData | null> {
  const client = new Anthropic({ timeout: 40_000, maxRetries: 1 });
  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: 2500,
    system: system(data.period.type),
    output_config: { effort: "low", format: zodOutputFormat(Ringkasan) },
    messages: [{ role: "user", content: `DATA (calculated by code):\n${JSON.stringify(data, null, 2)}${tambahan ? `\n\n${tambahan}` : ""}\n\nWrite the summary.` }],
  });
  await logUsage("uang_ringkasan", MODEL, response.usage.input_tokens, response.usage.output_tokens);
  if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens") return null;
  return response.parsed_output ?? null;
}

const semuaTeks = (k: RingkasanData) => [k.gambaran, k.bagus, ...k.perhatikan, ...k.saran, k.selanjutnya].join("\n");

/** AI -> periksa angka -> (sekali ulang) -> cadangan tanpa AI. */
export async function tulisRingkasanUang(data: DataRingkasan): Promise<{ text: string; pakaiAi: boolean }> {
  try {
    let k = await tanyaAi(data);
    if (k) {
      let asing = angkaTidakDikenal(semuaTeks(k), data);
      if (asing.length > 0) {
        console.warn("Money summary used numbers outside the data, retrying:", asing);
        k = await tanyaAi(data, `Your previous text contained numbers that are NOT in the data: ${asing.join(", ")}. Rewrite without them; use only numbers from DATA.`);
        asing = k ? angkaTidakDikenal(semuaTeks(k), data) : [1];
        if (asing.length > 0) k = null;
      }
      if (k) return { text: rapikanRupiah(format(data.period.label, data.period.type, k)), pakaiAi: true };
    }
  } catch (err) {
    console.error("Money summary failed:", err instanceof Anthropic.APIError ? `${err.status} ${err.message}` : String(err));
  }
  return { text: format(data.period.label, data.period.type, ringkasanCadangan(data)), pakaiAi: false };
}

export type HasilRingkasanUang = { ok: true; teks: string; pakaiAi: boolean; dibuat: string } | { ok: false; error: string };

/** Bangun data, tulis ringkasan, simpan (satu per periode; versi baru menggantikan). */
export async function buatRingkasanUang(jenis: JenisRingkasan, period: string, today: string): Promise<HasilRingkasanUang> {
  const mulai = (await ambilPengaturan()).mulaiSiklus;
  const periode = periodeRingkasan(jenis, period, today, mulai);
  if (!periode) return { ok: false, error: "That period isn't valid." };
  const [k, budgetRows, entri] = await Promise.all([ambilKeadaan(today), listBudgetRows(), listEntri()]);
  const data = susunDataRingkasan({
    periode,
    today,
    kategori: k.kategori.filter((c) => c.kind === "expense").map((c) => ({ id: c.id, name: c.name, icon: c.icon, tetap: c.tetap, mingguan: c.mingguan })),
    txs: k.txs,
    budgetRows,
    paylaterIds: new Set(k.akun.filter((a) => a.kind === "paylater").map((a) => a.id)),
    setoranGoal: entri.map((e) => ({ tanggal: e.tanggal, jumlah: e.jumlah })),
    mulai,
  });

  const hasil = await tulisRingkasanUang(data);
  if (!hasil.pakaiAi) {
    const lama = await bacaRingkasanUang(jenis, period);
    if (lama?.aiWritten) return { ok: false, error: "The AI couldn’t write it just now, so your previous summary was kept. Try again in a bit." };
  }
  await simpanRingkasanUang(jenis, period, hasil.text, hasil.pakaiAi, data);
  return { ok: true, teks: hasil.text, pakaiAi: hasil.pakaiAi, dibuat: new Date().toISOString() };
}

export type { RingkasanUang };
