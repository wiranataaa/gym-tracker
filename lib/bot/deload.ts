import { PANDUAN_DELOAD } from "../program/deload.ts";
import { cekDeload } from "../report/deloadCek.ts";
import { tglLengkap, todayWIB } from "../time.ts";
import { akhiriDeload, mulaiDeload } from "../workout/db.ts";
import type { Ctx } from "./handlers.ts";

/** /deload [mulai|selesai]: lihat status dan saran, atau mulai/akhiri minggu deload. */
export async function perintahDeload(ctx: Ctx, arg: string): Promise<void> {
  const today = ctx.today ?? todayWIB();
  const a = arg.trim().toLowerCase();

  try {
    if (a === "start" || a === "mulai") {
      const sampai = await mulaiDeload(today);
      await ctx.send(`🔋 Deload week started, until ${tglLengkap(sampai)}.\n${PANDUAN_DELOAD}\nToday’s workout is automatically the light version. Feeling fresh sooner? Send /deload end.`);
      return;
    }
    if (a === "end" || a === "selesai") {
      await akhiriDeload();
      await ctx.send("Deload ended. Back to normal volume.");
      return;
    }
  } catch (err) {
    console.error("Deload failed:", err);
    await ctx.send("Couldn’t change deload mode. Database migration 008 may not have been run.");
    return;
  }

  const s = await cekDeload(today);
  if (s.aktif) {
    await ctx.send(`🔋 Deload in progress${s.sampai ? ` until ${tglLengkap(s.sampai)}` : ""}.\n${PANDUAN_DELOAD}\nEnd early: /deload end`);
  } else if (s.perlu) {
    await ctx.send(`🔋 Deload recommended (light week):\n${s.alasan.map((x) => `• ${x}`).join("\n")}\n\n${PANDUAN_DELOAD}`, [
      [{ text: "🔋 Start 7-day deload", data: "dl:mulai" }, { text: "Not yet", data: "dl:nanti" }],
    ]);
  } else {
    await ctx.send(`No deload needed yet. It’s suggested about every 7 training weeks, or if performance drops on many exercises 2 sessions in a row.\nWant one anyway? /deload start`);
  }
}

export async function callbackDeload(ctx: Ctx, data: string): Promise<boolean> {
  if (data === "dl:mulai") {
    await perintahDeload(ctx, "mulai");
    return true;
  }
  if (data === "dl:nanti") {
    await ctx.send("Okay, back to normal. If you’re wrecked, send /deload start any time.");
    return true;
  }
  return false;
}
