import { bagiRamadan, hariKeRamadan, SARAN_LATIHAN_RAMADAN, type OverrideRamadan } from "../ramadan/ramadan.ts";
import { fmtInt, tglLengkap, todayWIB } from "../time.ts";
import { getSettings, setRamadanOverride } from "../workout/db.ts";
import type { Ctx } from "./handlers.ts";

/** Teks pembagian makan Ramadan (sahur, berbuka, setelah tarawih) dari target hari ini. */
export function teksBagiRamadan(kcal: number, proteinG: number): string[] {
  return bagiRamadan(kcal, proteinG).map((p) => `• ${p.nama}: ±${fmtInt(p.kcal)} kcal · protein ±${p.proteinG} g. ${p.saran}`);
}

/** /ramadan [on|off|auto]: lihat status atau ubah mode. */
export async function perintahRamadan(ctx: Ctx, arg: string): Promise<void> {
  const a = arg.trim().toLowerCase();
  if (a === "on" || a === "off" || a === "auto") {
    await setRamadanOverride(a as OverrideRamadan);
  } else if (a) {
    await ctx.send("Use: /ramadan on (force on), /ramadan off (force off), or /ramadan auto (follow the dates).");
    return;
  }

  const today = ctx.today ?? todayWIB();
  const s = await getSettings(today);
  const lines = [`🌙 Ramadan mode: ${s.ramadan_aktif ? "ON" : "off"} (setting: ${s.ramadan_override === "auto" ? "automatic by date" : s.ramadan_override === "on" ? "forced on" : "forced off"})`];
  lines.push(`Dates: fasting starts ${tglLengkap(s.ramadan_start)}, Eid ${tglLengkap(s.lebaran_date)} (change them in the app → Settings, since the government sets the official dates)`);
  const hari = hariKeRamadan(today, s.ramadan_start);
  if (!s.ramadan_aktif && hari != null) lines.push(`Ramadan starts in ${hari} days.`);

  if (s.ramadan_aktif) {
    lines.push("", `Target switches to maintenance: ${fmtInt(s.kcal_maintenance)} kcal · protein ${s.target_protein_g} g (hold weight and strength, don’t add).`, "Meal split:");
    lines.push(...teksBagiRamadan(s.kcal_maintenance, s.target_protein_g));
    lines.push("", `Training: ${SARAN_LATIHAN_RAMADAN}`);
  } else {
    lines.push("", `Current target: ${fmtInt(s.target_kcal)} kcal · protein ${s.target_protein_g} g. During Ramadan it switches to maintenance ${fmtInt(s.kcal_maintenance)} kcal.`);
  }
  await ctx.send(lines.join("\n"));
}
