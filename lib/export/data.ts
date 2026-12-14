import { namaProgram } from "../label.ts";
import { db, must } from "../supabase.ts";
import { todayWIB } from "../time.ts";
import { buatCsv } from "./csv.ts";
import { getCardioDetail } from "../workout/db.ts";
import { listAkun, listKategori, semuaTx } from "../finance/db.ts";

// Data untuk export CSV (dibuka di Google Sheets). Baca-saja.

export type JenisExport = "latihan" | "nutrisi" | "timbangan" | "uang";
export const JENIS_VALID: JenisExport[] = ["latihan", "nutrisi", "timbangan", "uang"];

/** Nama file unduhan dalam bahasa Inggris. */
export const NAMA_FILE: Record<JenisExport, string> = { latihan: "workouts", nutrisi: "meals", timbangan: "weigh-ins", uang: "money" };

/** Nilai yang tersimpan di database -> tulisan Inggris di file. */
const EN: Record<string, string> = {
  normal: "normal", singkat: "short", selesai: "done", berjalan: "in_progress", dilewati: "skipped",
  foto: "photo", teks: "text", favorit: "favorite", manual: "manual", draft: "draft", tersimpan: "saved",
  rendah: "low", sedang: "medium", tinggi: "high",
  pagi_puasa: "morning_fasted", sebelum_latihan: "before_training", setelah_makan: "after_eating", setelah_olahraga: "after_training", lainnya: "other",
  telegram: "telegram", foto_tanita: "tanita_photo",
};

const wibJam = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));

async function csvLatihan(): Promise<string> {
  const [days, sets] = await Promise.all([
    db().from("program_days").select("id,name").then((r) => must(r) as { id: number; name: string }[]),
    db()
      .from("workout_sets")
      .select("id,session_id,set_number,weight_kg,reps,rpe,is_warmup,exercises(name),workout_sessions(session_date,mode,energy,cardio_min,program_day_id,status)")
      .order("id")
      .limit(50000)
      .then(
        (r) =>
          must(r) as unknown as {
            id: number;
            session_id: number;
            set_number: number;
            weight_kg: number;
            reps: number;
            rpe: number | null;
            is_warmup: boolean;
            exercises: { name: string };
            workout_sessions: { session_date: string; mode: string; energy: number | null; cardio_min: number | null; program_day_id: number | null; status: string };
          }[],
      ),
  ]);
  const nama = new Map(days.map((d) => [d.id, d.name]));
  const kardio = await getCardioDetail([...new Set(sets.map((s) => s.session_id))]);
  const rows = sets
    .sort((a, b) => (a.workout_sessions.session_date === b.workout_sessions.session_date ? a.id - b.id : a.workout_sessions.session_date < b.workout_sessions.session_date ? -1 : 1))
    .map((s) => [
      s.workout_sessions.session_date,
      (s.workout_sessions.program_day_id && namaProgram(nama.get(s.workout_sessions.program_day_id) ?? "")) || "",
      EN[s.workout_sessions.mode] ?? s.workout_sessions.mode,
      EN[s.workout_sessions.status] ?? s.workout_sessions.status,
      s.workout_sessions.energy,
      s.workout_sessions.cardio_min,
      kardio.get(s.session_id)?.inclinePct ?? null,
      kardio.get(s.session_id)?.speedKmh ?? null,
      s.exercises.name,
      s.set_number,
      s.weight_kg,
      s.reps,
      s.rpe,
      s.is_warmup ? "yes" : "no",
      s.is_warmup ? 0 : Math.round(s.weight_kg * s.reps * 100) / 100,
    ]);
  return buatCsv(
    ["date", "program", "mode", "session_status", "energy_1_5", "cardio_min", "cardio_incline_pct", "cardio_speed_kmh", "exercise", "set_number", "weight_kg", "reps", "rpe", "warmup", "volume_kg"],
    rows,
  );
}

async function csvNutrisi(): Promise<string> {
  const meals = must(
    await db()
      .from("meals")
      .select("meal_date,eaten_at,description,source,status,portion_factor,total_kcal,protein_g,carbs_g,fat_g,kcal_min,kcal_max,confidence,meal_items(name,portion_g)")
      .order("meal_date")
      .order("eaten_at")
      .limit(20000),
  ) as unknown as {
    meal_date: string;
    eaten_at: string;
    description: string | null;
    source: string;
    status: string;
    portion_factor: number;
    total_kcal: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    kcal_min: number | null;
    kcal_max: number | null;
    confidence: string | null;
    meal_items: { name: string; portion_g: number | null }[];
  }[];
  return buatCsv(
    ["date", "time_wib", "description", "source", "status", "portion_x", "kcal", "protein_g", "carbs_g", "fat_g", "kcal_min", "kcal_max", "confidence", "items"],
    meals.map((m) => [
      m.meal_date,
      wibJam(m.eaten_at),
      m.description,
      EN[m.source] ?? m.source,
      EN[m.status] ?? m.status,
      m.portion_factor,
      m.total_kcal,
      m.protein_g,
      m.carbs_g,
      m.fat_g,
      m.kcal_min,
      m.kcal_max,
      (m.confidence && EN[m.confidence]) || m.confidence,
      m.meal_items.map((i) => (i.portion_g ? `${i.name} (${i.portion_g} g)` : i.name)).join("; "),
    ]),
  );
}

async function csvTimbangan(): Promise<string> {
  const rows = must(await db().from("body_measurements").select("*").order("measured_at").limit(20000)) as Record<string, unknown>[];
  return buatCsv(
    ["date", "time_wib", "weight_kg", "condition", "source", "body_fat_pct", "muscle_kg", "muscle_score", "bmi", "muscle_quality", "visceral_fat", "bone_kg", "water_pct", "bmr_kcal", "metabolic_age", "note"],
    rows.map((r) => [
      todayWIB(new Date(String(r.measured_at))),
      wibJam(String(r.measured_at)),
      r.weight_kg,
      EN[String(r.condition)] ?? r.condition,
      EN[String(r.source)] ?? r.source,
      r.body_fat_pct,
      r.muscle_mass_kg,
      r.muscle_score,
      r.bmi,
      r.muscle_quality,
      r.visceral_fat,
      r.bone_mass_kg,
      r.body_water_pct,
      r.bmr_kcal,
      r.metabolic_age,
      r.note,
    ]),
  );
}

async function csvUang(): Promise<string> {
  const [akun, kat, txs] = await Promise.all([listAkun(true), listKategori(true), semuaTx()]);
  const namaAkun = new Map(akun.map((a) => [a.id, a.name]));
  const namaKat = new Map(kat.map((c) => [c.id, c.name]));
  return buatCsv(
    ["date", "type", "amount_idr", "category", "account", "to_account", "payment_method", "note", "source"],
    txs
      .slice()
      .sort((a, b) => (a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : b.id - a.id))
      .map((t) => [t.tanggal, t.jenis, t.jumlah, t.kategoriId ? namaKat.get(t.kategoriId) : "", namaAkun.get(t.akunId), t.keAkunId ? namaAkun.get(t.keAkunId) : "", t.metode ?? "", t.catatan ?? "", EN[t.sumber] ?? t.sumber]),
  );
}

export async function buatExport(jenis: JenisExport): Promise<string> {
  if (jenis === "uang") return csvUang();
  if (jenis === "latihan") return csvLatihan();
  if (jenis === "nutrisi") return csvNutrisi();
  return csvTimbangan();
}
