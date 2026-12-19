import { namaOtot } from "../label.ts";
import { detectPR } from "../program/pr.ts";
import type { ExerciseSession } from "../program/types.ts";
import { parseSetText, resolveExercise } from "../parse/sets.ts";
import type { Keyboard } from "../telegram.ts";
import { fmtInt, fmtKg, todayWIB } from "../time.ts";
import { teksKardio } from "../program/kardioDetail.ts";
import {
  addWeight,
  closeStaleSessions,
  finishSession,
  getCardioDetail,
  getHistory,
  getOpenSession,
  getSessionById,
  getSessionSets,
  getSkipped,
  getTodayPlan,
  loadExercises,
  loadRecentSessions,
  logSets,
  savePlan,
  setSkipped,
  startSession,
  type ExerciseRow,
  type SessionRow,
} from "../workout/db.ts";
import { buildMenu, formatMenu, getSettings, isWorkoutDay, targetLine, type TodayMenu } from "../workout/menu.ts";
import { pratinjauBerikutnya } from "../workout/berikutnya.ts";
import { ambilCalon, batalkanGanti, lakukanGanti } from "../workout/ganti.ts";
import { ambilKesimpulanView } from "../workout/kesimpulan.ts";
import { gerakanBeres, gerakanSekarang, hitungSet, teksDilewati } from "../program/lewati.ts";
import { hariIstirahat, PESAN_WAKTU, type PilihanHari } from "../program/waktu.ts";
import { bannerTimbang } from "../workout/today.ts";
import { SARAN_KARDIO_ISTIRAHAT } from "../program/kardio.ts";

const TEKS_KARDIO_ISTIRAHAT = `🚶 ${SARAN_KARDIO_ISTIRAHAT}\nLog it: cardio 40 12 5.5 (minutes, incline %, km/h)`;
import { callbackSuplemen, catatKardio, pilihMenu, showGantiMenu, tampilSuplemen } from "./menuSuplemen.ts";
import { perintahRamadan } from "./ramadan.ts";
import { callbackDeload, perintahDeload } from "./deload.ts";
import { callbackTanita, handleTanita, KATA_TANITA } from "./tanita.ts";
import { tebakSetBebas } from "../ai/setBebas.ts";
import { bacaKodeSet, kodeSet } from "./kodeSet.ts";
import { buatKesimpulanSesi } from "../ai/summary.ts";
import { handleMakanText, handleNutriCallback, handlePhoto, showFavorites, showProgress } from "./nutrition.ts";
import { callbackTugas, perintahDone, perintahTasks, perintahTodo } from "./tugas.ts";
import { perintahReview } from "./review.ts";
import { callbackCatatan, perintahJournal, perintahNote, perintahNotes, perintahRemind, perintahReminders } from "./catatan.ts";
import { callbackTidur, perintahTidur, sudahBangun } from "./tidur.ts";
import { callbackUang, catatUangTeks, handleStruk, kelihatanUang, KATA_STRUK, perintahBudget, perintahGoals, perintahHariIni, perintahKas, perintahRingkasan, perintahTagihan, perintahSaldo, perintahUang } from "./uang.ts";
import { adaUang } from "../finance/uang.ts";

export type Ctx = {
  send: (text: string, keyboard?: Keyboard) => Promise<void>;
  /** Ganti isi pesan yang tombolnya diklik (kalau ada); kalau nggak ada, kirim pesan baru */
  edit?: (text: string, keyboard?: Keyboard) => Promise<void>;
  /** Unduh foto dari Telegram (diisi route; di tes diisi foto palsu) */
  downloadPhoto?: (fileId: string) => Promise<{ bytes: Uint8Array; mime: string } | null>;
  /** Bisa diisi saat tes supaya "hari ini" nggak bergantung jam asli */
  today?: string;
};

const HELP = [
  "Commands:",
  "/today — today’s workout + target weights",
  "/train — start the workout",
  "/short — 30-minute version for tired days",
  "/skip — skip training today (the queue doesn’t move)",
  "/finish — close the session",
  "/summary — AI summary of your last workout day (log dinner, whey, and creatine first)",
  "/skipset — gassed or equipment taken: skip the rest of the current exercise’s sets",
  "/swap — equipment taken: swap the current exercise (this session only)",
  "/next — peek at the next workout",
  "/weigh 71.4 gym — log body weight (add 'gym' if weighed at the gym before training, 'morning' if fasted after waking)",
  "/menu — switch today’s workout (main A/B/C or bonus D/E/F for variety)",
  "/ramadan — Ramadan mode status (on / off / auto to change)",
  "/deload — light-week advice; /deload start or /deload end",
  "Plain sentences work too, e.g. did bench 60 kg 10 reps 3 sets (I confirm before logging)",
  "/supps — log creatine and whey",
  "/sleep — recap + \"going to sleep\" / \"I'm awake\" buttons (or /wake). Manual: /sleep 23:30 6:00 slept well",
  "cardio 20 10 5.5 — log cardio: minutes, incline %, speed km/h (incline/speed optional)",
  "📸 Send a food photo — I estimate calories and protein",
  "",
  "💰 Money:",
  "warteg 25rb · bensin 30rb ocbc · kemarin kopi 20rb — log spending (account optional, BCA is the default)",
  "+15jt gaji bca — log income · tf 1jt bca ke ocbc — move money · bayar gopay later 500rb — pay off paylater",
  "nabung macbook 1jt — set money aside for a goal",
  "🧾 Send a receipt or QRIS proof photo with the caption 'struk' — I read the total (you confirm before saving)",
  "/money — balances + this month · /spent — today’s entries · /goals · /budget — what’s left per category (set one: /budget food 2jt) · /cash — cash in hand · /bills — paylater bills and due dates · /moneysummary week|month — AI summary · /balance bca 3.5jt — set a real balance",
  "",
  "📝 Notes:",
  "/note a thought #tag · /idea · /quote — save it (hashtags become tags)",
  "/remind tomorrow pay the bill · /remind 25 dec 14:00 lunch · /remind fri call mom — I message you the day before and on the day · /reminders — upcoming",
  "✅ Tasks: /todo fri 15:00 call the dentist (with a time I ping you right then) · /todo ! renew passport (high priority) · /tasks — open list · /done dentist",
  "🗓️ /review — your week across gym, money, notes and tasks (also arrives Sunday evening)",
  "/journal how today went — add to today’s journal (or just /journal for mood buttons) · /notes — latest notes",
  "",
  "⚖️ Send a Tanita screenshot with the caption 'tanita' — I read every body composition number (you confirm before saving)",
  "/food white rice + grilled chicken + 2 tempeh — estimate from text. Forgot the photo? Just type it: 'had 2 slices of pizza'",
  "/fav — log a favorite food with one tap",
  "/nutrition — today’s calories and protein",
  "",
  "Log sets by typing, e.g.",
  "bench 60x10  ·  bench 60x10x3  ·  bench 60 10,10,9  ·  squat 80 8 8 7 rpe8",
].join("\n");

// ---------- Tombol ----------

const MENU_BUTTONS: Keyboard = [
  [{ text: "💪 Let’s go", data: "mulai" }],
  [
    { text: "☀️ Train AM", data: "wk:pagi" },
    { text: "🌙 Train PM", data: "wk:malam" },
    { text: "😴 Rest day", data: "wk:istirahat" },
  ],
  [
    { text: "😮‍💨 Short version", data: "singkat" },
    { text: "⏭️ Skip today", data: "skip" },
  ],
  [{ text: "🔀 Switch workout", data: "ganti" }],
];

const DURING_BUTTONS: Keyboard = [
  [
    { text: "➡️ Next exercise", data: "next" },
    { text: "🏁 Finish", data: "selesai" },
  ],
  [
    { text: "🔁 Swap exercise", data: "gg" },
    { text: "⏭️ Skip rest sets", data: "lewati" },
  ],
];

// ---------- Util ----------

function best(sets: { weightKg: number; reps: number }[]): { weightKg: number; reps: number } {
  const w = Math.max(...sets.map((s) => s.weightKg));
  return { weightKg: w, reps: Math.max(...sets.filter((s) => s.weightKg === w).map((s) => s.reps)) };
}

function compareToLast(last: ExerciseSession | undefined, weightKg: number, reps: number[]): string {
  if (!last || last.sets.length === 0) return "First time logged, this is your baseline 👌";
  const prev = best(last.sets);
  const cur = { weightKg, reps: Math.max(...reps) };
  const prevTxt = `Last session: ${fmtKg(prev.weightKg)} kg × ${prev.reps}.`;
  if (cur.weightKg > prev.weightKg) return `${prevTxt} Weight up 👍`;
  if (cur.weightKg === prev.weightKg) {
    if (cur.reps > prev.reps) return `${prevTxt} Reps up 👍`;
    if (cur.reps === prev.reps) return `${prevTxt} Same, consistent.`;
    return `${prevTxt} Reps dipped a bit, normal when tired.`;
  }
  return `${prevTxt} Lighter than last time, that’s fine.`;
}

async function currentMode(today: string): Promise<"normal" | "singkat"> {
  return (await getTodayPlan(today))?.mode ?? "normal";
}

// ---------- Perintah ----------

async function showToday(ctx: Ctx, today: string, force = false): Promise<void> {
  // Sesi kemarin yang lupa /selesai ditutup dulu supaya antrean maju dengan benar
  await closeStaleSessions(today);
  const settings = await getSettings();
  const plan = await getTodayPlan(today);

  if (hariIstirahat(plan)) {
    await ctx.send(`😴 Rest day, your call. No nagging today and the queue stays put.\n\n${TEKS_KARDIO_ISTIRAHAT}\n\nChanged your mind? Tap below.`, [
      [
        { text: "☀️ Train AM", data: "wk:pagi" },
        { text: "🌙 Train PM", data: "wk:malam" },
      ],
    ]);
    return;
  }
  if (plan?.status === "dilewati") {
    await ctx.send("You skipped today. The queue doesn’t move; tomorrow it’s the same workout. Changed your mind? Send /train.");
    return;
  }
  if (!force && !isWorkoutDay(today, settings)) {
    await ctx.send(`😴 Today is a rest day.\n\n${TEKS_KARDIO_ISTIRAHAT}\n\nWant to lift anyway? Tap below.`, [
      [{ text: "💪 Train anyway", data: "menu" }],
    ]);
    return;
  }

  const menu = await buildMenu(today, plan?.mode ?? "normal");
  if (!menu) {
    await ctx.send("No workout program in the database yet.");
    return;
  }
  await ctx.send(formatMenu(menu, today, settings), MENU_BUTTONS);
}

async function startWorkout(ctx: Ctx, today: string): Promise<SessionRow | null> {
  await closeStaleSessions(today);
  const open = await getOpenSession(today);
  if (open) {
    await ctx.send("Today’s session is already running. Just type your sets, or /finish when you’re done.");
    return open;
  }

  const mode = await currentMode(today);
  const menu = await buildMenu(today, mode);
  if (!menu) {
    await ctx.send("No workout program in the database yet.");
    return null;
  }
  const session = await startSession(today, menu.day.id, mode);
  await savePlan(today, { program_day_id: menu.day.id, mode, status: "dikerjakan" });
  await ctx.send(`🔥 ${menu.day.name} started. Go!\n\n${formatMenu(menu, today, await getSettings())}`, DURING_BUTTONS);
  return session;
}

async function setMode(ctx: Ctx, today: string, mode: "normal" | "singkat"): Promise<void> {
  const open = await getOpenSession(today);
  if (open) {
    await ctx.send("The session already started, so the mode can’t change. Keep going, or /finish whenever you want to stop.");
    return;
  }
  await savePlan(today, { mode, status: "disarankan" });
  await ctx.send("Okay, short version: main lifts only, still counts as training 👍");
  await showToday(ctx, today, true);
}

async function setWaktuGym(ctx: Ctx, today: string, waktu: PilihanHari): Promise<void> {
  if (waktu === "istirahat") {
    if (await getOpenSession(today)) {
      await ctx.send("Today’s session is already running. To stop, send /finish.");
      return;
    }
    await savePlan(today, { plan: { waktu_gym: "istirahat" }, status: "dilewati" });
    await ctx.send(`${PESAN_WAKTU.istirahat}\n\n${TEKS_KARDIO_ISTIRAHAT}`);
    return;
  }
  const plan = await getTodayPlan(today);
  // Kalau tadinya di-skip atau istirahat, memilih jam berarti jadi latihan lagi
  await savePlan(today, { plan: { waktu_gym: waktu }, ...(plan?.status === "dilewati" ? { status: "disarankan" as const } : {}) });
  await ctx.send(PESAN_WAKTU[waktu]);
}

async function skipToday(ctx: Ctx, today: string): Promise<void> {
  const open = await getOpenSession(today);
  if (open) {
    await ctx.send("Today’s session is already running. To stop, send /finish.");
    return;
  }
  await savePlan(today, { status: "dilewati" });
  await ctx.send("Okay, skipping today. The queue doesn’t move, so tomorrow is the same workout. Rest up 🙌");
}

async function askEnergy(ctx: Ctx, today: string): Promise<void> {
  const open = await getOpenSession(today);
  if (!open) {
    await ctx.send("No session running today. Send /train first.");
    return;
  }
  await ctx.send("How was your energy? (1 = drained, 5 = great)", [
    [1, 2, 3, 4, 5].map((n) => ({ text: String(n), data: `energi:${open.id}:${n}` })),
  ]);
}

async function closeWorkout(ctx: Ctx, today: string, sessionId: number, energy: number): Promise<void> {
  await finishSession(sessionId, energy);

  const [sets, exercises, settings] = await Promise.all([getSessionSets(sessionId), loadExercises(), getSettings()]);
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const working = sets.filter((s) => !s.is_warmup);

  const history = await getHistory([...new Set(working.map((s) => s.exercise_id))], today);

  const lines: string[] = ["🏁 Workout done!", ""];
  const perExercise = new Map<number, typeof working>();
  for (const s of working) perExercise.set(s.exercise_id, [...(perExercise.get(s.exercise_id) ?? []), s]);

  let volume = 0;
  const volumeByGroup = new Map<string, number>();
  for (const [exId, list] of perExercise) {
    const ex = byId.get(exId);
    const vol = list.reduce((a, s) => a + s.weight_kg * s.reps, 0);
    volume += vol;
    if (ex) volumeByGroup.set(namaOtot(ex.muscle_group), (volumeByGroup.get(namaOtot(ex.muscle_group)) ?? 0) + vol);
    const top = best(list.map((s) => ({ weightKg: s.weight_kg, reps: s.reps })));
    lines.push(`• ${ex?.name ?? "Exercise"}: ${list.length} sets, best ${fmtKg(top.weightKg)} kg × ${top.reps}`);
    const last = history.get(exId)?.[0];
    if (last) lines.push(`   ${compareToLast(last, top.weightKg, [top.reps])}`);
  }

  if (working.length === 0) {
    lines.push("No sets logged. That’s okay, you still showed up 💪");
  } else {
    lines.push("");
    lines.push(`Total: ${working.length} sets · volume ${fmtInt(volume)} kg`);
    const groups = [...volumeByGroup.entries()].sort((a, b) => b[1] - a[1]).map(([g, v]) => `${g} ${fmtInt(v)}`);
    lines.push(`By muscle (kg): ${groups.join(" · ")}`);
  }
  lines.push(`Energy: ${energy}/5`);
  const sesiNow = await getSessionById(sessionId);
  if (sesiNow?.cardio_min) lines.push(`🚶 Cardio: ${teksKardio(sesiNow.cardio_min, (await getCardioDetail([sesiNow.id])).get(sesiNow.id) ?? null)}`);

  const skipped = await getSkipped(sessionId);
  if (skipped.length > 0 && sesiNow) {
    const menu = await buildMenu(today, sesiNow.mode, sesiNow.program_day_id);
    const teks = skipped.map((id) =>
      teksDilewati(byId.get(id)?.name ?? "Exercise", perExercise.get(id)?.length ?? 0, menu?.items.find((p) => p.exercise.id === id)?.sets ?? null),
    );
    lines.push(`⏭️ Skipped: ${teks.join(" · ")}`);
  }

  const next = await pratinjauBerikutnya(today, settings);
  if (next) lines.push(`Next: ${next.kapan} · ${next.dayName}`);
  lines.push(`🎯 Don’t forget nutrition: ${fmtInt(settings.target_kcal)} kcal · protein ${settings.target_protein_g} g`);
  if (!sesiNow?.cardio_min) lines.push("🚶 No cardio yet? Log it with: cardio 20 10 5.5 (minutes, incline %, km/h)");

  // Pengingat timbang di gym (hari latihan terakhir minggu itu)
  const timbang = await bannerTimbang(today, settings);
  if (timbang) lines.push("", timbang, "Log it: /weigh 71.4 gym");

  // Kesimpulan AI sengaja nggak otomatis: ditunggu sampai makan malam, whey, dan creatine dicatat
  const tombol: Keyboard = [];
  if (working.length > 0) {
    lines.push("", "🧠 AI summary: log dinner, whey, and creatine first, then tap the button (or send /summary).");
    tombol.push([{ text: "🧠 Get AI summary", data: `sum:${sessionId}` }]);
  }
  if (next) tombol.push([{ text: "👀 See next workout", data: "besok" }]);
  await ctx.send(lines.join("\n"), tombol.length ? tombol : undefined);
}

/**
 * Kirim kesimpulan AI satu sesi. Kalau sudah ada dan catatannya belum berubah, versi tersimpan yang
 * dikirim (nggak bayar AI lagi), kecuali `paksa` (tombol Update).
 */
async function kirimKesimpulan(ctx: Ctx, sessionId: number, paksa = false): Promise<void> {
  const tombol: Keyboard = [[{ text: "🔄 Update summary", data: `sumu:${sessionId}` }]];
  try {
    const sesi = await getSessionById(sessionId);
    if (!sesi) {
      await ctx.send("Workout not found.");
      return;
    }
    if (!paksa) {
      const set = (await getSessionSets(sessionId)).filter((s) => !s.is_warmup).length;
      const v = await ambilKesimpulanView(sessionId, sesi.session_date, set);
      if (v.teks && !v.basi) {
        await ctx.send(v.teks, tombol);
        return;
      }
    }
    await ctx.send("🧠 Writing your summary…");
    const k = await buatKesimpulanSesi(sessionId);
    await ctx.send(k.ok ? k.text : k.error, k.ok ? tombol : undefined);
  } catch (err) {
    console.error("Summary failed:", err);
    await ctx.send("Couldn’t create the summary right now. Try again in a bit with /summary.");
  }
}

/** /summary: hari latihan terakhir (hari ini, atau sebelumnya kalau udah lewat tengah malam). */
async function perintahKesimpulan(ctx: Ctx): Promise<void> {
  const terakhir = (await loadRecentSessions()).find((s) => s.status === "selesai");
  if (!terakhir) {
    await ctx.send("No finished workouts yet. Finish one first, then ask for a summary.");
    return;
  }
  await kirimKesimpulan(ctx, terakhir.id);
}

async function showNext(ctx: Ctx, today: string): Promise<void> {
  const open = await getOpenSession(today);
  if (!open) {
    await ctx.send("No session running. Send /train first.");
    return;
  }
  const menu = await buildMenu(today, open.mode, open.program_day_id);
  if (!menu) return;
  const [done, skipped] = await Promise.all([getSessionSets(open.id), getSkipped(open.id)]);
  const nextItem = pickNext(menu, done, skipped);
  if (!nextItem) {
    await ctx.send("Every exercise is done 🎉 Send /finish to close the session.", [[{ text: "🏁 Finish", data: "selesai" }]]);
    return;
  }
  await ctx.send(`Next: ${nextItem.exercise.name}\n${targetLine(nextItem)}\n↳ ${nextItem.target.note}`, DURING_BUTTONS);
}

function pickNext(menu: TodayMenu, doneSets: { exercise_id: number; is_warmup: boolean }[], skipped: number[]) {
  const selesai = hitungSet(doneSets.filter((s) => !s.is_warmup).map((s) => s.exercise_id));
  return menu.items.find((p) => !gerakanBeres({ exerciseId: p.exercise.id, sets: p.sets }, selesai, skipped));
}

/** Lewati sisa set gerakan yang sedang dikerjakan (udah nggak kuat, atau alatnya penuh). */
async function lewatiSekarang(ctx: Ctx, today: string): Promise<void> {
  const open = await getOpenSession(today);
  if (!open) {
    await ctx.send("No session running. Send /train first.");
    return;
  }
  const menu = await buildMenu(today, open.mode, open.program_day_id);
  if (!menu) return;
  const [sets, skipped] = await Promise.all([getSessionSets(open.id), getSkipped(open.id)]);
  const kerja = sets.filter((s) => !s.is_warmup).map((s) => s.exercise_id);
  const rencana = menu.items.map((p) => ({ exerciseId: p.exercise.id, sets: p.sets, item: p }));
  const sekarang = gerakanSekarang(rencana, kerja, skipped);
  if (!sekarang) {
    await ctx.send("Everything’s done, nothing to skip. Send /finish.", [[{ text: "🏁 Finish", data: "selesai" }]]);
    return;
  }
  const r = await setSkipped(open.id, sekarang.exerciseId, true);
  if (!r.ok) {
    await ctx.send(r.error);
    return;
  }
  const sudah = hitungSet(kerja).get(sekarang.exerciseId) ?? 0;
  const lines = [`⏭️ ${sekarang.item.exercise.name}: ${sudah === 0 ? "skipped" : `last ${sekarang.sets - sudah} set(s) skipped (${sudah} still logged)`}.`];
  const lanjut = gerakanSekarang(rencana, kerja, [...skipped, sekarang.exerciseId]);
  lines.push(lanjut ? `Next: ${lanjut.item.exercise.name} — ${targetLine(lanjut.item)}` : "All exercises done. Send /finish when ready.");
  await ctx.send(lines.join("\n"), [[{ text: "↩️ Undo skip", data: `balik:${sekarang.exerciseId}` }], ...DURING_BUTTONS.slice(0, 1)]);
}

/** Tawarkan pengganti untuk gerakan yang sedang dikerjakan (alatnya penuh). */
async function tawarkanGanti(ctx: Ctx, today: string): Promise<void> {
  const open = await getOpenSession(today);
  if (!open) {
    await ctx.send("No session running. Send /train first, then you can swap.");
    return;
  }
  const menu = await buildMenu(today, open.mode, open.program_day_id);
  if (!menu) return;
  const [sets, skipped] = await Promise.all([getSessionSets(open.id), getSkipped(open.id)]);
  const kerja = sets.filter((s) => !s.is_warmup).map((s) => s.exercise_id);
  const sekarang = gerakanSekarang(
    menu.items.map((p) => ({ exerciseId: p.exercise.id, sets: p.sets })),
    kerja,
    skipped,
  );
  if (!sekarang) {
    await ctx.send("Everything’s done, nothing to swap. Send /finish.", [[{ text: "🏁 Finish", data: "selesai" }]]);
    return;
  }
  const r = await ambilCalon(today, sekarang.exerciseId);
  if (!r.ok) {
    await ctx.send(r.error);
    return;
  }
  if (r.calon.length === 0) {
    await ctx.send(`No alternative for ${r.nama} yet. If the equipment stays taken, use /skipset.`, DURING_BUTTONS);
    return;
  }
  const lines = [`🔁 Swap ${r.nama} for what? (this session only)`, ""];
  r.calon.forEach((c, i) => lines.push(`${i + 1}. ${c.name} — ${c.alat}`, `   ${c.target}`));
  const tombol: Keyboard = r.calon.map((c, i) => [{ text: `${i + 1}. ${c.name}`, data: `gt:${sekarang.exerciseId}:${c.id}` }]);
  tombol.push([{ text: "❌ Never mind", data: "gt:x" }]);
  lines.push("", "Want a different exercise, or to change your program for good? Open the app → Swap exercise → Pick any exercise.");
  await ctx.send(lines.join("\n"), tombol);
}

async function pilihPengganti(ctx: Ctx, today: string, dari: number, ke: number): Promise<void> {
  const r = await lakukanGanti(today, dari, ke);
  if (!r.ok) {
    await ctx.send(r.error);
    return;
  }
  await ctx.send(`🔁 ${r.dari} swapped for ${r.ke.name}.\n${r.ke.target}\nLog sets as usual.`, [
    [{ text: "↩️ Revert", data: `gtb:${ke}` }],
    ...DURING_BUTTONS,
  ]);
}

async function balikPengganti(ctx: Ctx, today: string, ke: number): Promise<void> {
  const r = await batalkanGanti(today, ke);
  await ctx.send(r.ok ? "↩️ Back to the original exercise." : r.error, DURING_BUTTONS);
}

async function batalLewati(ctx: Ctx, today: string, exerciseId: number): Promise<void> {
  const open = await getOpenSession(today);
  if (!open) {
    await ctx.send("The session is already closed.");
    return;
  }
  const r = await setSkipped(open.id, exerciseId, false);
  await ctx.send(r.ok ? "↩️ Okay, it’s back on. Keep logging." : r.error, DURING_BUTTONS);
}

async function tampilBerikutnya(ctx: Ctx, today: string): Promise<void> {
  const p = await pratinjauBerikutnya(today, await getSettings());
  if (!p) {
    await ctx.send("No workout program in the database yet.");
    return;
  }
  const lines = [`👀 ${p.kapan}: ${p.dayName}`, ""];
  p.gerakan.forEach((g, i) => lines.push(`${i + 1}. ${g.name}`, `   ${g.target}`));
  lines.push("", `🚶 Cardio: ${p.kardioMenit} min`, "", "Preview only, no session started. Targets are based on your logs so far.");
  await ctx.send(lines.join("\n"));
}

const BANTUAN_FORMAT = "Couldn’t read that 🤔 Try it like this:\nbench 60x10x3\nbench 60 10,10,9\nsquat 80 8 8 7 rpe8\n\nFor commands, send /help.";

/** Format cepat gagal: coba kalimat bebas lewat AI kecil, lalu minta konfirmasi Nata (nggak langsung disimpan). */
async function tanyaKalimatBebas(ctx: Ctx, text: string): Promise<void> {
  // Pesan yang terlalu pendek atau panjang jelas bukan laporan set maupun makanan: nggak perlu panggil AI
  if (text.length < 4 || text.length > 200) {
    await ctx.send(BANTUAN_FORMAT);
    return;
  }
  const exercises = await loadExercises();
  const tebakan = await tebakSetBebas(text, exercises.map((e) => ({ nama: e.name, bodyweight: e.is_bodyweight })));
  // "tadi makan pizza 2 potong" tanpa /makan: arahkan ke penghitung kalori
  if (!tebakan.ok && tebakan.alasan === "makanan") {
    await handleMakanText(ctx, text);
    return;
  }
  if (!tebakan.ok) {
    await ctx.send(
      tebakan.alasan === "tidak_jelas"
        ? `Not sure what you mean. ${BANTUAN_FORMAT}`
        : tebakan.alasan === "error"
          ? `The AI can’t read that sentence right now. ${BANTUAN_FORMAT}`
          : BANTUAN_FORMAT,
    );
    return;
  }
  const s = tebakan.set;
  const ex = exercises.find((e) => e.name === s.gerakan)!;
  const kode = kodeSet({ exerciseId: ex.id, bebanKg: s.bebanKg, reps: s.reps, rpe: s.rpe, pemanasan: s.pemanasan });
  await ctx.send(
    `You mean: ${ex.name}${s.pemanasan ? " (warm-up)" : ""} ${fmtKg(s.bebanKg)} kg × ${s.reps.join(", ")}${s.rpe ? ` · RPE ${s.rpe}` : ""}?`,
    [[{ text: "✅ Log it", data: kode }, { text: "❌ No", data: "ft:x" }]],
  );
}

/** Tombol konfirmasi set dari kalimat bebas ("ft:..."). true kalau milik fitur ini. */
async function callbackKalimatBebas(ctx: Ctx, today: string, data: string): Promise<boolean> {
  if (data === "ft:x") {
    await ctx.send("Okay, not logged. Retype in the quick format, e.g. bench 60x10x3");
    return true;
  }
  if (!data.startsWith("ft:")) return false;
  const s = bacaKodeSet(data);
  if (!s) {
    await ctx.send("That button is invalid. Please retype your set.");
    return true;
  }
  const exercise = (await loadExercises()).find((e) => e.id === s.exerciseId);
  if (!exercise) {
    await ctx.send("Exercise not found.");
    return true;
  }
  await catatSetKeSesi(ctx, today, exercise, { weightKg: s.bebanKg, reps: s.reps, rpe: s.rpe, isWarmup: s.pemanasan });
  return true;
}

async function logText(ctx: Ctx, today: string, text: string): Promise<void> {
  const parsed = parseSetText(text);
  if (!parsed.ok) return tanyaKalimatBebas(ctx, text);

  const exercises = await loadExercises();
  // Nama yang cocok ke beberapa gerakan ("bench"): utamakan yang ada di menu hari ini
  const sesiIni = await getOpenSession(today);
  const menuIni = await buildMenu(today, sesiIni?.mode ?? (await currentMode(today)), sesiIni?.program_day_id);
  const found = resolveExercise(parsed.exerciseQuery, exercises, menuIni?.items.map((p) => p.exercise.id) ?? []);
  if (found.kind === "none") {
    await ctx.send(`"${parsed.exerciseQuery}" isn’t in the list. Available exercises:\n${exercises.map((e) => `• ${e.name}`).join("\n")}`);
    return;
  }
  if (found.kind === "ambiguous") {
    await ctx.send(`"${parsed.exerciseQuery}" could mean:\n${found.candidates.map((c) => `• ${c.name}`).join("\n")}\nTry again with a fuller name.`);
    return;
  }
  const exercise: ExerciseRow = exercises.find((e) => e.id === found.exercise.id)!;
  return catatSetKeSesi(ctx, today, exercise, parsed);
}

/** Simpan set ke sesi hari ini (sesi dimulai otomatis kalau belum ada), lalu balas dengan perbandingan dan PR. */
async function catatSetKeSesi(
  ctx: Ctx,
  today: string,
  exercise: ExerciseRow,
  parsed: { weightKg: number; reps: number[]; rpe: number | null; isWarmup: boolean },
): Promise<void> {
  // Kalau belum /mulai, sesi dimulai otomatis (input secepat mungkin)
  await closeStaleSessions(today);
  let session = await getOpenSession(today);
  let autoStarted = "";
  if (!session) {
    const mode = await currentMode(today);
    const menu = await buildMenu(today, mode);
    if (!menu) {
      await ctx.send("No workout program in the database yet.");
      return;
    }
    session = await startSession(today, menu.day.id, mode);
    await savePlan(today, { program_day_id: menu.day.id, mode, status: "dikerjakan" });
    autoStarted = `(${menu.day.name} started automatically.)\n`;
  }

  const [history, before] = await Promise.all([getHistory([exercise.id], today), getSessionSets(session.id)]);
  const pastSessions = history.get(exercise.id) ?? [];
  const previousSets = [
    ...pastSessions.flatMap((s) => s.sets),
    ...before.filter((s) => s.exercise_id === exercise.id && !s.is_warmup).map((s) => ({ weightKg: s.weight_kg, reps: s.reps })),
  ];

  await logSets({
    sessionId: session.id,
    exerciseId: exercise.id,
    weightKg: parsed.weightKg,
    reps: parsed.reps,
    rpe: parsed.rpe,
    isWarmup: parsed.isWarmup,
  });

  const lines: string[] = [];
  if (autoStarted) lines.push(autoStarted.trim());
  const repsTxt = parsed.reps.join(", ");
  lines.push(`✅ ${exercise.name}${parsed.isWarmup ? " (warm-up)" : ""}: ${fmtKg(parsed.weightKg)} kg × ${repsTxt}${parsed.rpe ? ` · RPE ${parsed.rpe}` : ""}`);

  if (!parsed.isWarmup) {
    lines.push(compareToLast(pastSessions[0], parsed.weightKg, parsed.reps));

    let prE1rm = false;
    let prReps = false;
    let prevBest: number | null = null;
    let running = previousSets;
    for (const reps of parsed.reps) {
      const r = detectPR({ weightKg: parsed.weightKg, reps }, running);
      prE1rm ||= r.e1rm;
      prReps ||= r.reps;
      prevBest = r.previousBestE1rm;
      running = [...running, { weightKg: parsed.weightKg, reps }];
    }
    if (prE1rm) lines.push(`🎉 New PR! Estimated 1RM is up${prevBest ? ` (was about ${fmtKg(prevBest)} kg)` : ""}.`);
    else if (prReps) lines.push(`🎉 Rep PR at ${fmtKg(parsed.weightKg)} kg!`);

    const mode = session.mode;
    const menu = await buildMenu(today, mode, session.program_day_id);
    if (menu) {
      const planned = menu.items.find((p) => p.exercise.id === exercise.id);
      const doneNow =
        before.filter((s) => s.exercise_id === exercise.id && !s.is_warmup).length + parsed.reps.length;
      if (planned) lines.push(`${exercise.name}: ${doneNow}/${planned.sets} set${doneNow >= planned.sets ? " ✅" : ""}`);
      const after = [
        ...before,
        ...parsed.reps.map(() => ({ exercise_id: exercise.id, is_warmup: false })),
      ];
      const nxt = pickNext(menu, after, await getSkipped(session.id));
      if (nxt && (!planned || doneNow >= planned.sets)) lines.push(`Next: ${nxt.exercise.name} — ${targetLine(nxt)}`);
      else if (!nxt) lines.push("All exercises done! Send /finish when you’re satisfied. (You shouldn’t be.)");
    }
  }

  await ctx.send(lines.join("\n"), DURING_BUTTONS);
}

async function logWeight(ctx: Ctx, arg: string): Promise<void> {
  const m = arg.toLowerCase().match(/(\d+(?:[.,]\d+)?)/);
  if (!m) {
    await ctx.send("Example: /weigh 71.4\nAdd 'morning' if you just woke up, used the toilet, and haven’t eaten: /weigh 71.4 morning");
    return;
  }
  const kg = parseFloat(m[1].replace(",", "."));
  if (!(kg >= 30 && kg <= 250)) {
    await ctx.send("That number looks wrong. Try again, e.g. /weigh 71.4");
    return;
  }
  const a = arg.toLowerCase();
  const condition = /\bgym\b|\bsebelum\b|\bbefore\b/.test(a)
    ? "sebelum_latihan"
    : /\bpagi\b|\bmorning\b/.test(a)
      ? "pagi_puasa"
      : /\bsetelah\b|\bhabis\b|\bafter\b/.test(a)
        ? "setelah_olahraga"
        : "lainnya";
  const { previous, avg7 } = await addWeight(kg, condition);
  const standar = condition === "sebelum_latihan" || condition === "pagi_puasa";
  const label = { sebelum_latihan: "before training at the gym", pagi_puasa: "morning, fasted", setelah_olahraga: "after training", setelah_makan: "after eating", lainnya: "" }[condition];
  const lines = [`⚖️ Logged ${fmtKg(kg)} kg${standar ? ` (standard condition: ${label})` : label ? ` (${label})` : ""}.`];
  if (previous != null) {
    const d = kg - previous;
    lines.push(`Vs previous weigh-in: ${d >= 0 ? "+" : ""}${fmtKg(d)} kg`);
  }
  lines.push(`7-day average: ${fmtKg(avg7)} kg`);
  if (!standar) lines.push("Tip: weigh at the gym BEFORE training on your last training day of the week, and add 'gym': /weigh 71.4 gym");
  await ctx.send(lines.join("\n"));
}

// ---------- Pintu masuk ----------

export type BotUpdate = {
  text?: string;
  callbackData?: string;
  /** file_id foto terbesar yang dikirim, plus keterangannya */
  photoFileId?: string;
  caption?: string;
};

export async function handleBotInput(input: BotUpdate, ctx: Ctx): Promise<void> {
  const today = ctx.today ?? todayWIB();

  if (input.photoFileId) {
    // Foto dengan caption "tanita" = layar timbangan komposisi badan; selain itu dianggap makanan
    if (KATA_TANITA.test(input.caption ?? "")) return handleTanita(ctx, input.photoFileId, input.caption);
    // Caption soal struk/bayar atau ada jumlah rupiahnya = bukti pengeluaran, bukan makanan
    if (KATA_STRUK.test(input.caption ?? "") || adaUang(input.caption ?? "")) return handleStruk(ctx, input.photoFileId, input.caption);
    return handlePhoto(ctx, input.photoFileId, input.caption);
  }

  if (input.callbackData) {
    const data = input.callbackData;
    if (await callbackTanita(ctx, data)) return;
    if (await callbackDeload(ctx, data)) return;
    if (await callbackCatatan(ctx, today, data)) return;
    if (await callbackTugas(ctx, today, data)) return;
    if (await callbackTidur(ctx, data)) return;
    if (await callbackUang(ctx, data)) return;
    if (await callbackKalimatBebas(ctx, today, data)) return;
    if (await handleNutriCallback(ctx, data)) return;
    if (data === "mulai") return void (await startWorkout(ctx, today));
    if (data === "singkat") return setMode(ctx, today, "singkat");
    const wk = data.match(/^wk:(pagi|malam|istirahat)$/);
    if (wk) return setWaktuGym(ctx, today, wk[1] as PilihanHari);
    if (data === "skip") return skipToday(ctx, today);
    if (data === "menu") return showToday(ctx, today, true);
    if (data === "ganti") return showGantiMenu(ctx, today);
    const pm = data.match(/^pm:(\d+)$/);
    if (pm) return pilihMenu(ctx, today, Number(pm[1]), () => showToday(ctx, today, true));
    if (await callbackSuplemen(ctx, today, data)) return;
    if (data === "next") return showNext(ctx, today);
    if (data === "lewati") return lewatiSekarang(ctx, today);
    if (data === "gg") return tawarkanGanti(ctx, today);
    if (data === "gt:x") return ctx.send("Okay, no swap.", DURING_BUTTONS);
    const gt = data.match(/^gt:(\d+):(\d+)$/);
    if (gt) return pilihPengganti(ctx, today, Number(gt[1]), Number(gt[2]));
    const gtb = data.match(/^gtb:(\d+)$/);
    if (gtb) return balikPengganti(ctx, today, Number(gtb[1]));
    if (data === "besok") return tampilBerikutnya(ctx, today);
    const balik = data.match(/^balik:(\d+)$/);
    if (balik) return batalLewati(ctx, today, Number(balik[1]));
    if (data === "selesai") return askEnergy(ctx, today);
    const sum = data.match(/^(sumu?):(\d+)$/);
    if (sum) return kirimKesimpulan(ctx, Number(sum[2]), sum[1] === "sumu");
    const e = data.match(/^energi:(\d+):([1-5])$/);
    if (e) return closeWorkout(ctx, today, parseInt(e[1], 10), parseInt(e[2], 10));
    return;
  }

  const text = (input.text ?? "").trim();
  if (!text) return;

  if (text.startsWith("/")) {
    const [rawCmd, ...rest] = text.split(/\s+/);
    const cmd = rawCmd.toLowerCase().replace(/@.*$/, "");
    switch (cmd) {
      case "/start":
        return ctx.send("Hey Nata! 💪 Daily Tracker bot is on.\nSend /today for your workout, a receipt photo or 25rb for money, or /help for commands.");
      case "/bantuan":
      case "/help":
        return ctx.send(HELP);
      case "/today":
      case "/hari_ini":
        return showToday(ctx, today);
      case "/train":
      case "/mulai":
        return void (await startWorkout(ctx, today));
      case "/short":
      case "/singkat":
        return setMode(ctx, today, "singkat");
      case "/skip":
        return skipToday(ctx, today);
      case "/finish":
      case "/selesai":
        return askEnergy(ctx, today);
      case "/summary":
      case "/kesimpulan":
        return perintahKesimpulan(ctx);
      case "/skipset":
      case "/lewati":
        return lewatiSekarang(ctx, today);
      case "/swap":
      case "/ganti":
        return tawarkanGanti(ctx, today);
      case "/next":
      case "/besok":
        return tampilBerikutnya(ctx, today);
      case "/weigh":
      case "/timbang":
        return logWeight(ctx, rest.join(" "));
      case "/food":
      case "/makan":
        return handleMakanText(ctx, rest.join(" "));
      case "/fav":
        return showFavorites(ctx);
      case "/nutrition":
      case "/nutrisi":
        return showProgress(ctx);
      case "/menu":
        return showGantiMenu(ctx, today);
      case "/ramadan":
        return perintahRamadan(ctx, rest.join(" "));
      case "/deload":
        return perintahDeload(ctx, rest.join(" "));
      case "/supps":
      case "/suplemen":
        return tampilSuplemen(ctx, today);
      case "/sleep":
      case "/tidur":
        return perintahTidur(ctx, rest.join(" "));
      case "/wake":
      case "/bangun":
        return sudahBangun(ctx);
      case "/cardio":
      case "/kardio":
        return catatKardio(ctx, today, rest.join(" "));
      case "/money":
      case "/uang":
        return perintahUang(ctx);
      case "/spent":
      case "/pengeluaran":
        return perintahHariIni(ctx);
      case "/balance":
      case "/saldo":
        return perintahSaldo(ctx, rest.join(" "));
      case "/goals":
      case "/tujuan":
        return perintahGoals(ctx);
      case "/save":
      case "/nabung":
        return catatUangTeks(ctx, `nabung ${rest.join(" ")}`);
      case "/budget":
        return perintahBudget(ctx, rest.join(" "));
      case "/cash":
      case "/kas":
        return perintahKas(ctx);
      case "/bills":
      case "/tagihan":
        return perintahTagihan(ctx);
      case "/moneysummary":
      case "/ringkasuang":
        return perintahRingkasan(ctx, rest.join(" "));
      case "/note":
      case "/catat":
        return perintahNote(ctx, "note", rest.join(" "));
      case "/idea":
      case "/ide":
        return perintahNote(ctx, "idea", rest.join(" "));
      case "/quote":
      case "/kutipan":
        return perintahNote(ctx, "quote", rest.join(" "));
      case "/notes":
      case "/catatan":
        return perintahNotes(ctx);
      case "/remind":
      case "/ingatkan":
        return perintahRemind(ctx, today, rest.join(" "));
      case "/reminders":
      case "/pengingat":
        return perintahReminders(ctx, today);
      case "/todo":
      case "/tugas":
        return perintahTodo(ctx, today, rest.join(" "));
      case "/tasks":
      case "/todos":
        return perintahTasks(ctx, today);
      case "/done":
      case "/selesaitugas":
        return perintahDone(ctx, rest.join(" "));
      case "/review":
        return perintahReview(ctx);
      case "/journal":
      case "/jurnal":
        return perintahJournal(ctx, today, rest.join(" "));
      default:
        return ctx.send("Unknown command. Send /help for the list.");
    }
  }

  // "kardio 20" / "cardio 20 10 5.5" (menit, incline, speed) tanpa garis miring
  const kardio = text.match(/^(?:kardio|cardio)\s+(\d.*)$/i);
  if (kardio) return catatKardio(ctx, today, kardio[1]);

  // Ada jumlah rupiah (25rb, 1,5jt, 25.000) = catatan keuangan. Angka latihan (60x10) nggak pernah kebaca uang.
  if (kelihatanUang(text)) return catatUangTeks(ctx, text);

  return logText(ctx, today, text);
}
