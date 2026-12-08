import { dayTotals } from "../nutrition/db.ts";
import { batalSuplemen, catatSuplemen, getSuplemen, hitungHariIni, listSuplemen } from "../suplemen/db.ts";
import type { Keyboard } from "../telegram.ts";
import { bacaPerintahKardio, teksKardio } from "../program/kardioDetail.ts";
import { fmtInt, fmtKg } from "../time.ts";
import { getFinishedSession, getOpenSession, getSettings, loadProgram, savePlan, saveCardio } from "../workout/db.ts";
import { simpanKardioBebas } from "../kardio/db.ts";
import type { Ctx } from "./handlers.ts";

// ---------- Ganti menu (variasi kalau latihan tiap hari) ----------

export async function showGantiMenu(ctx: Ctx, today: string): Promise<void> {
  const open = await getOpenSession(today);
  if (open) {
    await ctx.send("Today’s session already started, so the workout can’t change. /finish first if you want.");
    return;
  }
  const { days } = await loadProgram();
  const urut = [...days].sort((a, b) => (a.kind === b.kind ? a.position - b.position : a.kind === "utama" ? -1 : 1));
  const rows: Keyboard = urut.map((d) => [{ text: `${d.kind === "bonus" ? "✨" : "🏋️"} ${d.name}`, data: `pm:${d.id}` }]);
  await ctx.send(
    "Pick today’s workout.\n🏋️ = main Full Body (A/B/C)\n✨ = bonus for variety if you train more than 3x a week (D/E/F)\n\nPicking a bonus doesn’t move the A→B→C queue.",
    rows,
  );
}

export async function pilihMenu(ctx: Ctx, today: string, dayId: number, tampilkan: () => Promise<void>): Promise<void> {
  if (await getOpenSession(today)) {
    await ctx.send("Today’s session already started, so the workout can’t change.");
    return;
  }
  const { days } = await loadProgram();
  if (!days.some((d) => d.id === dayId)) {
    await ctx.send("That workout wasn’t found.");
    return;
  }
  await savePlan(today, { program_day_id: dayId, status: "disarankan" });
  await tampilkan();
}

// ---------- Kardio ----------

/** "cardio 20" atau "cardio 20 10 5.5" (menit, incline %, km/jam). */
export async function catatKardio(ctx: Ctx, today: string, teks: string): Promise<void> {
  const p = bacaPerintahKardio(teks);
  if (p === "salah") {
    await ctx.send(
      ["Couldn’t read that. Examples:", "• cardio 20 (minutes)", "• cardio 20 10 5.5 (minutes, incline %, speed km/h)", "• cardio 20 incline 12 speed 5"].join("\n"),
    );
    return;
  }
  const detail = { inclinePct: p.inclinePct, speedKmh: p.speedKmh };
  const kosong = { inclinePct: null, speedKmh: null };
  // Masuk ke sesi hari ini (yang jalan, atau yang sudah selesai). Tanpa sesi = kardio hari istirahat.
  const sesi = (await getOpenSession(today)) ?? (await getFinishedSession(today));
  let lengkap: boolean;
  if (sesi) {
    lengkap = await saveCardio(sesi.id, p.menit === 0 ? null : p.menit, p.menit === 0 ? kosong : detail);
  } else {
    if (!(await simpanKardioBebas(today, p.menit, detail))) {
      await ctx.send("No workout today, and rest-day cardio needs database update 015 first. Ask for it to be run in Supabase.");
      return;
    }
    lengkap = true;
  }
  if (p.menit === 0) {
    await ctx.send("Cardio cleared for today.");
    return;
  }
  const lines = [`🚶 ${sesi ? "Cardio" : "Rest-day cardio"} logged: ${teksKardio(p.menit, lengkap ? detail : null)}. Nice!`];
  if (!lengkap && (p.inclinePct != null || p.speedKmh != null)) lines.push("(Incline/speed not saved yet: database update 014 hasn’t been run.)");
  if (p.inclinePct == null && p.speedKmh == null) lines.push("Tip: add incline and speed too, e.g. cardio 20 10 5.5");
  await ctx.send(lines.join("\n"));
}

// ---------- Suplemen ----------

// Yang berkalori (whey) bisa beberapa dosis sehari; sisanya (creatine) sekali sehari.
const banyakDosis = (s: { kcal: number }) => s.kcal > 0;

export async function tampilSuplemen(ctx: Ctx, today: string): Promise<void> {
  const [list, hitung] = await Promise.all([listSuplemen(true), hitungHariIni(today)]);
  if (list.length === 0) {
    await ctx.send("No supplements. (The table is empty or not ready.)");
    return;
  }
  const lines = ["💊 Today’s supplements", ""];
  const rows: Keyboard = [];
  for (const s of list) {
    const n = hitung.get(s.id) ?? 0;
    if (banyakDosis(s)) {
      lines.push(`${n > 0 ? "✅" : "⬜"} ${s.name} — ${s.doseDesc}: ${n}x (${fmtInt(s.kcal)} kcal · P ${fmtKg(s.proteinG)} g per dose, counted in nutrition)`);
      rows.push([
        { text: `➕ ${s.name.split(" ")[0]} +1`, data: `sp:${s.id}` },
        ...(n > 0 ? [{ text: "↩️ Undo", data: `spx:${s.id}` }] : []),
      ]);
    } else {
      lines.push(`${n > 0 ? "✅" : "⬜"} ${s.name} — ${s.doseDesc}${s.proteinG > 0 ? ` (P ${fmtKg(s.proteinG)} g, counted in nutrition)` : ""}${n > 0 ? " · taken" : ""}`);
      rows.push([{ text: n > 0 ? `↩️ Undo ${s.name.split(" ")[0]}` : `✅ ${s.name.split(" ")[0]} taken`, data: n > 0 ? `spx:${s.id}` : `sp:${s.id}` }]);
    }
  }
  lines.push("", "Set whey calories/protein in the app (Nutrition tab → Supplements) from your product label.");
  await ctx.send(lines.join("\n"), rows);
}

/** Tangani tombol "sp:{id}" (catat) dan "spx:{id}" (batal). true kalau memang milik fitur ini. */
export async function callbackSuplemen(ctx: Ctx, today: string, data: string): Promise<boolean> {
  const m = data.match(/^(sp|spx):(\d+)$/);
  if (!m) return false;
  const id = Number(m[2]);
  const sup = await getSuplemen(id);
  if (!sup) {
    await ctx.send("Supplement not found.");
    return true;
  }

  if (m[1] === "spx") {
    const ok = await batalSuplemen(id, today);
    await ctx.send(ok ? `↩️ ${sup.name} undone.` : `No ${sup.name} logged today.`);
    return true;
  }

  // Yang tanpa kalori (creatine) cukup sekali sehari; ketukan kedua nggak menggandakan
  const sudah = (await hitungHariIni(today)).get(id) ?? 0;
  if (!banyakDosis(sup) && sudah > 0) {
    await ctx.send(`✅ ${sup.name} already logged today.`);
    return true;
  }

  await catatSuplemen(id, today);
  if (sup.kcal > 0 || sup.proteinG > 0) {
    const [t, s] = await Promise.all([dayTotals(today), getSettings()]);
    await ctx.send(
      `${banyakDosis(sup) ? "🥤" : "✅"} ${sup.name} ${banyakDosis(sup) ? "+1" : "logged"} (${fmtInt(sup.kcal)} kcal · P ${fmtKg(sup.proteinG)} g).\n📊 Today: ${fmtInt(t.kcal)} / ${fmtInt(s.target_kcal)} kcal · protein ${fmtKg(t.proteinG)} / ${s.target_protein_g} g`,
    );
  } else {
    await ctx.send(`✅ ${sup.name} logged. Daily consistency is what counts.`);
  }
  return true;
}
