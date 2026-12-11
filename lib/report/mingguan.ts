import { daftarKardioBebas } from "../kardio/db.ts";
import { batasLemak } from "../nutrition/lemak.ts";
import { posisiRecomp, RENTANG_RECOMP_KG, type Fase } from "../program/fase.ts";
import { dailyValues, outlook, weeklyRate, windowAverage } from "../body/trend.ts";
import { listMeasurements, getTargets } from "../body/db.ts";
import { PANDUAN_DELOAD } from "../program/deload.ts";
import { estimate1RM } from "../program/pr.ts";
import { cekDeload, type StatusDeload } from "./deloadCek.ts";
import { recentDays } from "../nutrition/db.ts";
import { db, must } from "../supabase.ts";
import { fmtInt, fmtKg, tglLengkap, tglSingkat } from "../time.ts";
import { getHistory, getSettings } from "../workout/db.ts";
import { exercisesWithData, getProgress, listSessions } from "../workout/history.ts";
import { awalMinggu, geser, sesiPerMinggu, sesuaikanKalori, skorKonsistensi, stagnan, streakMinggu, type Penyesuaian } from "./hitung.ts";

// Laporan mingguan (Minggu malam). Semua angka dihitung kode.

export type Laporan = {
  mingguMulai: string;
  mingguSelesai: string;
  sesi: { selesai: number; target: number; skor: number; streak: number; singkat: number };
  berat: {
    rataSekarang: number | null;
    rataMingguLalu: number | null;
    laju: number | null;
    lajuLalu: number | null;
    targetKg: number;
    targetTanggal: string;
    hariLagi: number | null;
    butuhPerMinggu: number | null;
    proyeksiKg: number | null;
    /** laporan lama nggak punya: dianggap bulk */
    fase?: Fase;
  };
  pr: { nama: string; e1rm: number; kg: number; reps: number }[];
  stagnan: string[];
  nutrisi: {
    hariTercatat: number;
    rataKcal: number | null;
    rataProtein: number | null;
    hariProteinTercapai: number;
    targetKcal: number;
    targetProtein: number;
    /** laporan lama nggak punya field lemak */
    rataLemak?: number | null;
    batasLemak?: number;
    hariLemakAman?: number;
  };
  kalori: Penyesuaian & { sebelum: number };
  deload: StatusDeload;
  /** kardio di hari istirahat minggu itu (laporan lama nggak punya) */
  kardioBebas?: { kali: number; menit: number };
};

const koma = (n: number) => String(n);
const tanda = (n: number) => `${n >= 0 ? "+" : ""}${koma(n)}`;

export async function hitungLaporan(hariMinggu: string): Promise<Laporan> {
  const mulai = awalMinggu(hariMinggu);
  const [settings, targets, sesiList, ukur] = await Promise.all([getSettings(), getTargets(), listSessions(300), listMeasurements()]);

  // --- Latihan ---
  const selesai = sesiList.filter((s) => s.status === "selesai" && s.totalSets > 0);
  const perMinggu = sesiPerMinggu(selesai.map((s) => s.date));
  const jumlah = perMinggu.get(mulai) ?? 0;
  const sesiMingguIni = selesai.filter((s) => s.date >= mulai && s.date <= hariMinggu);
  const target = settings.sessions_per_week;

  // --- Berat ---
  const harian = dailyValues(ukur.map((m) => ({ date: m.date, weightKg: m.weightKg })));
  const rataSekarang = windowAverage(harian, hariMinggu);
  const rataLalu = windowAverage(harian, geser(hariMinggu, -7));
  const laju = weeklyRate(harian, hariMinggu);
  const lajuLalu = (() => {
    const a = windowAverage(harian, geser(hariMinggu, -7));
    const b = windowAverage(harian, geser(hariMinggu, -14));
    return a != null && b != null ? Math.round((a - b) * 100) / 100 : null;
  })();
  const o = outlook({ daily: harian, today: hariMinggu, targetKg: targets.targetKg, targetDate: targets.lebaranDate });

  // --- PR minggu ini ---
  const setMinggu = must(
    await db()
      .from("workout_sets")
      .select("exercise_id,weight_kg,reps,exercises(name),workout_sessions!inner(session_date,status)")
      .eq("is_warmup", false)
      .in("workout_sessions.status", ["selesai", "berjalan"])
      .gte("workout_sessions.session_date", mulai)
      .lte("workout_sessions.session_date", hariMinggu),
  ) as unknown as { exercise_id: number; weight_kg: number; reps: number; exercises: { name: string } }[];

  const idMinggu = [...new Set(setMinggu.map((s) => s.exercise_id))];
  const riwayat = await getHistory(idMinggu, mulai);
  const pr: Laporan["pr"] = [];
  for (const id of idMinggu) {
    const sebelum = (riwayat.get(id) ?? []).flatMap((s) => s.sets);
    if (sebelum.length === 0) continue; // pertama kali dicatat bukan PR
    const terbaikSebelum = Math.max(...sebelum.map((s) => estimate1RM(s.weightKg, s.reps)));
    const baris = setMinggu.filter((s) => s.exercise_id === id);
    const top = baris.reduce((a, s) => (estimate1RM(s.weight_kg, s.reps) > estimate1RM(a.weight_kg, a.reps) ? s : a));
    const e = estimate1RM(top.weight_kg, top.reps);
    if (e > terbaikSebelum) pr.push({ nama: top.exercises.name, e1rm: e, kg: top.weight_kg, reps: top.reps });
  }

  // --- Stagnan ---
  const stag: string[] = [];
  for (const ex of (await exercisesWithData()).slice(0, 12)) {
    const p = await getProgress(ex.id);
    if (stagnan(p.points.map((x) => x.e1rm))) stag.push(ex.name);
  }

  const kardioBebas = await daftarKardioBebas(mulai, hariMinggu);

  // --- Nutrisi 7 hari ---
  const hari = await recentDays(7, hariMinggu);
  const nutrisi: Laporan["nutrisi"] = {
    hariTercatat: hari.length,
    rataKcal: hari.length ? Math.round(hari.reduce((a, h) => a + h.kcal, 0) / hari.length) : null,
    rataProtein: hari.length ? Math.round(hari.reduce((a, h) => a + h.proteinG, 0) / hari.length) : null,
    hariProteinTercapai: hari.filter((h) => h.proteinG >= settings.target_protein_g).length,
    targetKcal: settings.target_kcal,
    targetProtein: settings.target_protein_g,
    rataLemak: hari.length ? Math.round(hari.reduce((a, h) => a + h.fatG, 0) / hari.length) : null,
    batasLemak: batasLemak(settings.target_kcal).maksG,
    hariLemakAman: hari.filter((h) => h.fatG <= batasLemak(settings.target_kcal).maksG).length,
  };

  // Yang disesuaikan adalah target biasa (lean bulk). Saat Ramadan targetnya dijaga, nggak diubah otomatis.
  const kalori = {
    sebelum: settings.target_kcal_normal,
    ...sesuaikanKalori({ kcalSekarang: settings.target_kcal_normal, lajuMingguIni: laju, lajuMingguLalu: lajuLalu, ramadan: settings.ramadan_aktif, fase: settings.fase }),
  };

  return {
    mingguMulai: mulai,
    mingguSelesai: hariMinggu,
    sesi: {
      selesai: jumlah,
      target,
      skor: skorKonsistensi(jumlah, target),
      streak: streakMinggu(perMinggu, mulai, target),
      singkat: sesiMingguIni.filter((s) => s.mode === "singkat").length,
    },
    berat: {
      rataSekarang,
      rataMingguLalu: rataLalu,
      laju,
      lajuLalu,
      targetKg: targets.targetKg,
      targetTanggal: targets.lebaranDate,
      hariLagi: o?.daysLeft ?? null,
      butuhPerMinggu: o?.neededPerWeek ?? null,
      proyeksiKg: o?.projectedKg ?? null,
      fase: settings.fase,
    },
    pr,
    stagnan: stag,
    nutrisi,
    kalori,
    deload: await cekDeload(hariMinggu),
    kardioBebas: { kali: kardioBebas.length, menit: kardioBebas.reduce((a, k) => a + k.menit, 0) },
  };
}

export function formatLaporan(l: Laporan): string {
  const x: string[] = [];
  x.push(`📊 Weekly report (${tglSingkat(l.mingguMulai)} – ${tglSingkat(l.mingguSelesai)})`, "");

  // Latihan
  x.push("🏋️ Training");
  const flame = l.sesi.skor >= 100 ? " 🔥" : "";
  x.push(`• ${l.sesi.selesai} of ${l.sesi.target} sessions → consistency ${l.sesi.skor}%${flame}`);
  if (l.sesi.streak > 0) x.push(`• Streak: ${l.sesi.streak} week${l.sesi.streak === 1 ? "" : "s"} in a row on target`);
  else if (l.sesi.selesai === 0) x.push("• No training this week. That’s fine; the program picks up where it left off.");
  if (l.sesi.singkat > 0) x.push(`• ${l.sesi.singkat} short-version sessions (they still count)`);
  if (l.kardioBebas && l.kardioBebas.kali > 0) x.push(`• Rest-day cardio: ${l.kardioBebas.kali}x, ${l.kardioBebas.menit} min total 🚶`);
  x.push("");

  // Berat
  x.push("⚖️ Body weight");
  const b = l.berat;
  if (b.rataSekarang == null) {
    x.push("• No weigh-ins in the last 7 days. Weigh in so the trend shows.");
  } else {
    const dibanding = b.rataMingguLalu != null ? ` (last week ${fmtKg(b.rataMingguLalu)} → ${tanda(Math.round((b.rataSekarang - b.rataMingguLalu) * 100) / 100)} kg)` : "";
    x.push(`• 7-day average: ${fmtKg(b.rataSekarang)} kg${dibanding}`);
    if (b.fase === "recomp") {
      const pos = posisiRecomp(b.rataSekarang, b.targetKg);
      x.push(`• Recomp: holding ${fmtKg(b.targetKg)} ± ${RENTANG_RECOMP_KG} kg → ${pos === "pas" ? "in range ✅" : pos === "di_atas" ? "above the range, the calorie rule below handles it" : "below the range, make sure you eat enough"}`);
    } else if (b.hariLagi != null && b.hariLagi > 0) {
      x.push(`• Goal ${fmtKg(b.targetKg)} kg by ${tglLengkap(b.targetTanggal)}: ${b.hariLagi} days left${b.butuhPerMinggu != null ? `, needs ±${fmtKg(b.butuhPerMinggu)} kg/week` : ""}`);
      if (b.proyeksiKg != null) x.push(`• At the current pace: about ${fmtKg(b.proyeksiKg)} kg by then`);
    }
  }
  x.push("");

  // PR dan stagnan
  x.push("🏆 PRs this week");
  if (l.pr.length === 0) x.push("• No PRs this week.");
  for (const p of l.pr) x.push(`• ${p.nama}: estimated 1RM ${fmtKg(p.e1rm)} kg (${fmtKg(p.kg)} × ${p.reps})`);
  if (l.stagnan.length > 0) {
    x.push("");
    x.push("😴 Stalled exercises (no new best in the last 3 sessions)");
    for (const s of l.stagnan) x.push(`• ${s}`);
    x.push("Suggestion: make sure you sleep and eat enough, or vary reps/tempo before adding weight.");
  }
  x.push("");

  // Nutrisi
  x.push("🍽️ Nutrition");
  const n = l.nutrisi;
  if (n.hariTercatat === 0 || n.rataKcal == null) {
    x.push("• No meals logged this week. Send food photos to the bot so calories and protein get counted.");
  } else {
    x.push(`• ${n.hariTercatat} days logged · average ${fmtInt(n.rataKcal)} kcal (target ${fmtInt(n.targetKcal)}) · protein ${n.rataProtein} g (target ${n.targetProtein})`);
    x.push(`• Protein target hit ${n.hariProteinTercapai} of ${n.hariTercatat} days`);
    if (n.rataLemak != null && n.batasLemak != null) x.push(`• Fat: average ${n.rataLemak} g (limit ${n.batasLemak} g), under the limit ${n.hariLemakAman ?? 0} of ${n.hariTercatat} days`);
  }
  x.push("");

  // Kalori minggu depan
  x.push("🔧 Next week’s calorie target");
  x.push(l.kalori.berubah ? `• ${fmtInt(l.kalori.sebelum)} → ${fmtInt(l.kalori.kcalBaru)} kcal. ${l.kalori.alasan}` : `• Stays at ${fmtInt(l.kalori.kcalBaru)} kcal. ${l.kalori.alasan}`);

  if (l.deload.aktif) {
    x.push("", `🔋 Deload week in progress${l.deload.sampai ? ` until ${tglSingkat(l.deload.sampai)}` : ""}. Enjoy the recovery.`);
  } else if (l.deload.perlu) {
    x.push("", "🔋 Deload suggested (light week)", ...l.deload.alasan.map((a) => `• ${a}`), `${PANDUAN_DELOAD}`, "Start it any time with /deload start (or in the app → Settings).");
  }
  return x.join("\n");
}

/** Sudah pernah dibuat untuk minggu ini? (kalau tabelnya belum ada, anggap belum) */
export async function laporanSudahAda(hariMinggu: string): Promise<boolean> {
  const { data, error } = await db().from("weekly_reports").select("id").eq("week_end", hariMinggu).maybeSingle();
  if (error) return false;
  return !!data;
}

/** Simpan laporan dan terapkan perubahan target kalori. Mengembalikan false kalau tabel belum siap. */
export async function simpanDanTerapkan(l: Laporan, teks: string): Promise<boolean> {
  const { error } = await db()
    .from("weekly_reports")
    .insert({ week_end: l.mingguSelesai, report_text: teks, data: l, kcal_before: l.kalori.sebelum, kcal_after: l.kalori.kcalBaru });
  if (error) {
    console.error("Gagal simpan laporan mingguan (sudah jalanin 005_laporan.sql?):", error.message);
    return false;
  }
  if (l.kalori.berubah) {
    must(await db().from("settings").update({ target_kcal: l.kalori.kcalBaru, updated_at: new Date().toISOString() }).eq("id", 1));
  }
  return true;
}

export async function laporanTerakhir(): Promise<{ week_end: string; report_text: string } | null> {
  const { data, error } = await db().from("weekly_reports").select("week_end,report_text").order("week_end", { ascending: false }).limit(1).maybeSingle();
  if (error) return null; // tabel belum ada
  return data as { week_end: string; report_text: string } | null;
}
