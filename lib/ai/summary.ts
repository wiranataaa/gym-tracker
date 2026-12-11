import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { db, must } from "../supabase.ts";
import { getSessionById, getSettings } from "../workout/db.ts";
import type { Fase } from "../program/fase.ts";
import { angkaTurunan, buildSummaryInput, type SummaryInput } from "../workout/summaryData.ts";
import { logUsage } from "./usage.ts";
import { angkaTidakDikenal } from "./validasi.ts";

// Kesimpulan latihan harian. Kode menghitung SEMUA angka (lib/workout/summaryData.ts);
// AI hanya menuliskan penjelasan, dan teksnya diperiksa supaya nggak ada angka karangan.

export const MODEL = "claude-sonnet-5-5";

const Kesimpulan = z.object({
  berubah: z.string().describe("What changed compared to the previous session. Max 2 sentences, name exercises and numbers from the data."),
  pertahankan: z.string().describe("What to keep doing. Max 2 sentences."),
  perbaiki: z.array(z.string()).describe("1-2 concrete things to improve. If there really are none, one small realistic point."),
  nutrisi: z.string().describe("That day's calories, protein, and logged supplements from the data. Max 3 sentences."),
  tidur: z
    .string()
    .describe("Sleep and rest: bedtime, wake time, duration, gym time, and whether rest was enough, from the data. Max 3 sentences. If sleep data is null, say it wasn't logged and ask him to log it tomorrow morning."),
  besok: z.string().describe("What comes after this workout: the next day (which workout, or rest). Max 1-2 sentences."),
});
type KesimpulanData = z.infer<typeof Kesimpulan>;

const TUJUAN: Record<Fase, string> = {
  bulk: "lean bulking, aiming to gain weight slowly",
  recomp: "in a recomp: holding his weight while losing belly fat and keeping/building muscle, so protein and not overshooting calories matter most",
};

const system = (fase: Fase) => `You are a gym buddy who knows the data, writing a daily workout summary for Nata (27, ${TUJUAN[fase]}).

Hard rules:
- Use ONLY numbers that appear in DATA. Don't calculate, guess, or round new numbers. Only mention a difference when it's obvious from two numbers in the data.
- Don't claim anything that isn't in the data: technique/form, muscle feel, stress, or intentions. You only know DATA.
- Write in casual English, short and to the point. Name specific exercises and numbers. Write numbers in English format (2,700 and 62.5). Never mention data field names or phrases like "status is"; just say it naturally.
- Be honest: if progress stalled or reps dropped, say so plainly with one concrete suggestion. No generic motivation unrelated to the data.
- If jumlah_makan_tercatat = 0, say no meals were logged today; don't guess calories.
- "lemak_g" is fat eaten and "batas_lemak_g" is his daily fat ceiling (he wants to lose belly fat). Mention fat briefly in the nutrition part: say if he stayed under the ceiling or went over (by how much, only if that difference is obvious from the two numbers). If over, give one concrete tip like grilled instead of fried, or little or no coconut-milk gravy.
- "suplemen" = doses logged that day. 0 means NOT LOGGED, not necessarily not taken; say "not logged". Mention supplements briefly in the nutrition part. Whey is already included in the calories and protein.
- If "ditulis" is "a later day", that day is already over: write in the past tense, treat the nutrition numbers as final, and never say "today", "tonight", or tell him to still do something that day. Tips should be about next time. "besok" is the day after the workout date.
- If "ditulis" is "same day", the nutrition numbers are what's logged so far.
- If energy is 1-2, link it to performance carefully (no blaming). If mode is "short" (30-minute version), credit him for showing up.
- No medical advice. If the data mentions pain or injury, suggest resting that part and seeing a health professional if it persists.
- Weights at this gym go in steps of 2 kg.
- "gerakan_dilewati" = exercises whose remaining sets Nata skipped on purpose (tired or equipment taken; the reason is UNKNOWN, don't guess). State it without blaming.
- "gerakan_diganti" = exercises swapped for others this session (usually equipment taken). That's not a weakness; don't compare the swapped exercise's weight with the original's.
- For sleep, use ONLY the "tidur" and "jam_gym" parts of DATA. Write times exactly as in the data (HH:MM, e.g. 23:30), never as "11 pm". Mention bedtime, wake time, duration, and gym time. Judge enough/not enough from "status" and durasi_jam vs target_jam; don't invent your own threshold.
- If sleep was short (status "too little" or "a bit short"), link it to that day's performance/energy carefully: it's a possibility, not a fact. If sleep was enough but performance dropped, don't blame sleep.
- "catatan_nata" is Nata's own note about his sleep (may be in Indonesian); you may quote it briefly. If he often struggles to sleep, give one light general sleep tip (consistent bedtime, less screen time before bed), not medical advice.
- If "tidur_lain" exists, he slept more than once that day: durasi_jam and durasi_teks are the TOTAL; jam_tidur/jam_bangun are the longest sleep.
- If tidur is null, do NOT guess bedtime or duration.`;

function formatKesimpulan(hari: string, k: KesimpulanData): string {
  return [
    `🧠 ${hari} summary`,
    "",
    "📈 What changed",
    k.berubah,
    "",
    "✅ Keep doing",
    k.pertahankan,
    "",
    "🔧 Improve",
    ...k.perbaiki.slice(0, 2).map((p) => `• ${p}`),
    "",
    "🍽️ Nutrition",
    k.nutrisi,
    "",
    "😴 Sleep & rest",
    k.tidur,
    "",
    "➡️ Next up",
    k.besok,
  ].join("\n");
}

const kg = (n: number) => String(n);

/** Kalimat tidur murni dari data (dipakai di cadangan tanpa AI). */
export function tidurCadangan(i: SummaryInput): string {
  const t = i.tidur;
  const gym = `Gym started ${i.jam_gym.mulai}${i.jam_gym.selesai ? `, ended ${i.jam_gym.selesai}` : ""}.`;
  if (!t) return `Last night's sleep isn't logged. ${gym} Log it tomorrow morning (app or /sleep 23:30 6:00) so we can see if you're resting enough.`;
  const status = t.status === "cukup" ? "enough" : t.status === "agak_kurang" ? "a bit short" : "too little";
  const cerita = t.catatan_nata ? ` You said: “${t.catatan_nata}”.` : "";
  const jam = t.tidur_lain?.length
    ? `Slept ${[{ jam_tidur: t.jam_tidur, jam_bangun: t.jam_bangun }, ...t.tidur_lain].map((x) => `${x.jam_tidur} to ${x.jam_bangun}`).join(" and ")}, ${t.durasi_teks} total`
    : `Slept ${t.jam_tidur} to ${t.jam_bangun} (${t.durasi_teks})`;
  return `${jam}, ${status} against a ${t.target_jam}-hour target. ${gym}${cerita}`;
}

/** Cadangan tanpa AI kalau panggilan gagal atau angkanya ketahuan mengarang. Murni dari data. */
export function kesimpulanCadangan(i: SummaryInput): KesimpulanData {
  const naik = i.gerakan.filter((g) => g.perbandingan === "beban_naik" || g.perbandingan === "rep_naik");
  const turun = i.gerakan.filter((g) => g.perbandingan === "rep_turun" || g.perbandingan === "lebih_ringan");
  const pr = i.gerakan.filter((g) => g.pr);
  const n = i.nutrisi_hari_ini;

  return {
    berubah:
      naik.length > 0
        ? `Up on ${naik.map((g) => `${g.nama} (${kg(g.terbaik_kg)} kg × ${g.terbaik_reps})`).join(", ")}.${pr.length ? ` PR: ${pr.map((g) => g.nama).join(", ")}.` : ""}`
        : `${i.total_set_kerja} sets logged, nothing up compared to last session yet.`,
    pertahankan: `You showed up: ${i.total_set_kerja} sets, ${i.total_volume_kg.toLocaleString("en-US")} kg volume in ${i.program_hari}.`,
    perbaiki: [
      turun.length > 0
        ? `Check ${turun.map((g) => g.nama).join(", ")}: below your last session.`
        : "Keep your technique clean before adding weight.",
      ...(i.gerakan_dilewati.length > 0 ? [`Skipped today: ${i.gerakan_dilewati.map((g) => g.nama).join(", ")}. Try to finish them next session.`] : []),
    ],
    nutrisi:
      (n.jumlah_makan_tercatat === 0
        ? "No meals logged."
        : `${n.kcal.toLocaleString("en-US")} of ${n.target_kcal.toLocaleString("en-US")} kcal, protein ${n.protein_g} of ${n.target_protein_g} g, fat ${n.lemak_g} of ${n.batas_lemak_g} g max${n.lemak_g > n.batas_lemak_g ? " (over)" : ""}.`) +
      (i.suplemen.length > 0 ? ` ${i.suplemen.map((s) => `${s.nama}: ${s.diminum > 0 ? `${s.diminum}x` : "not logged"}`).join(", ")}.` : ""),
    tidur: tidurCadangan(i),
    besok: i.besok.jenis === "latihan" ? `${i.besok.hari}: ${i.besok.nama_program ?? "workout"}.` : `${i.besok.hari} is a rest day. After that: ${i.besok.nama_program ?? "workout"}.`,
  };
}

type Hasil = { text: string; pakaiAi: boolean };

/** Kode internal di data diterjemahkan sebelum dikirim ke AI, supaya nggak bocor ke teksnya. */
const KODE: Record<string, string> = {
  cukup: "enough", agak_kurang: "a bit short", kurang: "too little", singkat: "short", latihan: "workout", istirahat: "rest",
  beban_naik: "weight up", rep_naik: "reps up", rep_turun: "reps down", lebih_ringan: "lighter", sama: "same", pertama: "first time",
  hari_itu: "same day", hari_lain: "a later day",
};
const keInggris = (_kunci: string, nilai: unknown) => (typeof nilai === "string" ? (KODE[nilai] ?? nilai) : nilai);

async function tanyaAi(input: SummaryInput, tambahan?: string): Promise<KesimpulanData | null> {
  const client = new Anthropic({ timeout: 25_000, maxRetries: 1 });
  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: 3000,
    system: system((await getSettings()).fase),
    output_config: { effort: "low", format: zodOutputFormat(Kesimpulan) },
    messages: [
      {
        role: "user",
        content: `DATA (calculated by code):\n${JSON.stringify(input, keInggris, 2)}${tambahan ? `\n\n${tambahan}` : ""}\n\nWrite the summary.`,
      },
    ],
  });
  await logUsage("kesimpulan_harian", MODEL, response.usage.input_tokens, response.usage.output_tokens);
  if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens") return null;
  return response.parsed_output ?? null;
}

function semuaTeks(k: KesimpulanData): string {
  return [k.berubah, k.pertahankan, ...k.perbaiki, k.nutrisi, k.tidur, k.besok].join("\n");
}

/** Buat kesimpulan: AI -> periksa angka -> (sekali ulang) -> cadangan tanpa AI. */
export async function tulisKesimpulan(input: SummaryInput): Promise<Hasil> {
  const turunan = angkaTurunan(input);
  try {
    let k = await tanyaAi(input);
    if (k) {
      let asing = angkaTidakDikenal(semuaTeks(k), input, turunan);
      if (asing.length > 0) {
        console.warn("AI summary used numbers outside the data, retrying:", asing);
        k = await tanyaAi(input, `Your previous text contained numbers that are NOT in the data: ${asing.join(", ")}. Rewrite without them; use only numbers from DATA.`);
        asing = k ? angkaTidakDikenal(semuaTeks(k), input, turunan) : [1];
        if (asing.length > 0) k = null;
      }
      if (k) return { text: formatKesimpulan(input.hari, k), pakaiAi: true };
    }
  } catch (err) {
    console.error("AI summary failed:", err instanceof Anthropic.APIError ? `${err.status} ${err.message}` : String(err));
  }
  return { text: formatKesimpulan(input.hari, kesimpulanCadangan(input)), pakaiAi: false };
}

export type HasilKesimpulan = (Hasil & { ok: true; tanggal: string }) | { ok: false; error: string };

/**
 * Bangun data, tulis kesimpulan, simpan di daily_summaries (satu per tanggal, versi baru menggantikan lama).
 * Kalau AI lagi gagal dan sudah ada versi tulisan AI, versi lama dipertahankan (nggak ditimpa cadangan).
 */
export async function buatKesimpulanSesi(sessionId: number): Promise<HasilKesimpulan> {
  const sesi = await getSessionById(sessionId);
  if (!sesi) return { ok: false, error: "Workout not found." };
  if (sesi.status !== "selesai") return { ok: false, error: "Finish the workout first, then get the summary." };
  const input = await buildSummaryInput(sessionId);
  if (!input) return { ok: false, error: "Workout not found." };
  if (input.total_set_kerja === 0) return { ok: false, error: "No sets logged in this workout, so there’s nothing to summarize." };

  const hasil = await tulisKesimpulan(input);
  if (!hasil.pakaiAi) {
    const lama = await bacaKesimpulan(input.tanggal);
    if ((lama?.raw as { ditulis_ai?: boolean } | null)?.ditulis_ai) {
      return { ok: false, error: "The AI couldn’t write it just now, so your previous summary was kept. Try again in a bit." };
    }
  }
  must(
    await db()
      .from("daily_summaries")
      .upsert({ summary_date: input.tanggal, summary_text: hasil.text, raw_numbers: { ...input, session_id: sessionId, ditulis_ai: hasil.pakaiAi } }, { onConflict: "summary_date" }),
  );
  return { ok: true, ...hasil, tanggal: input.tanggal };
}

/** Kesimpulan tersimpan untuk satu tanggal, beserta angka yang dipakai waktu dibuat. */
export async function bacaKesimpulan(tanggal: string): Promise<{ teks: string; raw: unknown } | null> {
  const r = must(await db().from("daily_summaries").select("summary_text,raw_numbers").eq("summary_date", tanggal).maybeSingle()) as {
    summary_text: string;
    raw_numbers: unknown;
  } | null;
  return r ? { teks: r.summary_text, raw: r.raw_numbers } : null;
}

export async function ambilKesimpulan(tanggal: string): Promise<string | null> {
  return (await bacaKesimpulan(tanggal))?.teks ?? null;
}

/** Tanggal-tanggal (dari daftar) yang sudah punya kesimpulan; buat tanda di History. */
export async function tanggalAdaKesimpulan(tanggal: string[]): Promise<Set<string>> {
  if (tanggal.length === 0) return new Set();
  const rows = must(await db().from("daily_summaries").select("summary_date").in("summary_date", [...new Set(tanggal)])) as { summary_date: string }[];
  return new Set(rows.map((r) => r.summary_date));
}
