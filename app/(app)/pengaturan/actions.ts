"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth.ts";
import { simpanPengaturanDb, type Pengaturan } from "@/lib/pengaturan/db.ts";
import { todayWIB } from "@/lib/time.ts";
import { akhiriDeload, mulaiDeload } from "@/lib/workout/db.ts";
import { gantiDiProgram } from "@/lib/program/atur.ts";

type Result = { ok: true } | { ok: false; error: string };

const TANGGAL = /^\d{4}-\d{2}-\d{2}$/;
const dalam = (n: number, min: number, max: number) => Number.isFinite(n) && n >= min && n <= max;

function selisihHari(a: string, b: string): number {
  return Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86_400_000);
}

export async function mulaiDeloadApp(): Promise<Result> {
  await requireOwner();
  try {
    await mulaiDeload(todayWIB());
  } catch {
    return { ok: false, error: "Failed. Database migration 008 may not have been run." };
  }
  for (const path of ["/gym", "/pengaturan"]) revalidatePath(path);
  return { ok: true };
}

export async function akhiriDeloadApp(): Promise<Result> {
  await requireOwner();
  try {
    await akhiriDeload();
  } catch {
    return { ok: false, error: "Failed. Database migration 008 may not have been run." };
  }
  for (const path of ["/gym", "/pengaturan"]) revalidatePath(path);
  return { ok: true };
}

export async function simpanPengaturan(p: Pengaturan): Promise<Result> {
  await requireOwner();

  if (!dalam(p.targetKcal, 1800, 4500)) return { ok: false, error: "Calorie target must be 1,800-4,500" };
  if (!dalam(p.kcalMaintenance, 1800, 4500)) return { ok: false, error: "Maintenance calories must be 1,800-4,500" };
  if (!dalam(p.targetProteinG, 60, 300)) return { ok: false, error: "Protein target must be 60-300 g" };
  if (!Number.isInteger(p.sessionsPerWeek) || p.sessionsPerWeek < 1 || p.sessionsPerWeek > 7) return { ok: false, error: "Sessions per week must be 1-7" };
  if (!dalam(p.targetWeightKg, 40, 150) || !dalam(p.stretchTargetKg, 40, 150)) return { ok: false, error: "Goal weight must be 40-150 kg" };
  if (p.stretchTargetKg < p.targetWeightKg) return { ok: false, error: "The next goal can’t be lower than the main goal" };
  if (!["auto", "on", "off"].includes(p.ramadanOverride)) return { ok: false, error: "Invalid Ramadan mode" };
  if (p.fase !== "bulk" && p.fase !== "recomp") return { ok: false, error: "Invalid goal phase" };
  if (!TANGGAL.test(p.ramadanStart) || !TANGGAL.test(p.lebaranDate)) return { ok: false, error: "Invalid date" };
  const lama = selisihHari(p.ramadanStart, p.lebaranDate);
  if (lama < 28 || lama > 32) return { ok: false, error: "The first fasting day to Eid should be 29-30 days. Check the dates." };

  const faseOk = await simpanPengaturanDb({
    ...p,
    targetWeightKg: Math.round(p.targetWeightKg * 10) / 10,
    stretchTargetKg: Math.round(p.stretchTargetKg * 10) / 10,
  });
  for (const path of ["/gym", "/nutrisi", "/badan", "/pengaturan"]) revalidatePath(path);
  if (!faseOk) return { ok: false, error: "Saved, except the goal phase: run database update 015 in Supabase first." };
  return { ok: true };
}

/** Ganti gerakan di program untuk seterusnya (Settings → Your program). */
export async function gantiProgramApp(pdeId: number, keId: number): Promise<{ ok: true; dari: string; ke: string } | { ok: false; error: string }> {
  await requireOwner();
  if (![pdeId, keId].every((n) => Number.isInteger(n) && n > 0)) return { ok: false, error: "Invalid data" };
  const r = await gantiDiProgram(pdeId, keId);
  if (r.ok) for (const path of ["/gym", "/pengaturan"]) revalidatePath(path);
  return r;
}
