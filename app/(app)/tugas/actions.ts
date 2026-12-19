"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth.ts";
import { hapusTugas, selesaiTugas, setPrioritas, tambahTugas, tundaTugas, type Prioritas } from "@/lib/tugas/db.ts";
import { tanggalValid } from "@/lib/catatan/waktu.ts";
import { jamWIB, todayWIB } from "@/lib/time.ts";

type Result = { ok: true } | { ok: false; error: string };

const refresh = () => revalidatePath("/tugas");
const validId = (n: number) => Number.isInteger(n) && n > 0;

export async function tambahTugasApp(input: { title: string; note: string; date: string; time: string; priority: string }): Promise<Result> {
  await requireOwner();
  const title = (input.title ?? "").trim();
  if (!title) return { ok: false, error: "What needs doing?" };
  if (title.length > 200) return { ok: false, error: "Title too long (200 characters max)" };
  const date = input.date || null;
  if (date) {
    if (!tanggalValid(date)) return { ok: false, error: "Invalid date" };
    if (date < todayWIB()) return { ok: false, error: "That date has already passed" };
  }
  const time = input.time || null;
  if (time) {
    if (!date) return { ok: false, error: "Pick a date to go with the time" };
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return { ok: false, error: "Invalid time" };
    if (date === todayWIB() && time < jamWIB()) return { ok: false, error: "That time has already passed today" };
  }
  if (!["normal", "high"].includes(input.priority)) return { ok: false, error: "Invalid priority" };
  await tambahTugas({ title, note: input.note ?? "", priority: input.priority as Prioritas, date, time, source: "app" });
  refresh();
  return { ok: true };
}

export async function selesaiTugasApp(id: number, done: boolean): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid data" };
  await selesaiTugas(id, !!done);
  refresh();
  return { ok: true };
}

export async function tundaTugasApp(id: number): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid data" };
  await tundaTugas(id, todayWIB());
  refresh();
  return { ok: true };
}

export async function prioritasTugasApp(id: number, high: boolean): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid data" };
  await setPrioritas(id, high ? "high" : "normal");
  refresh();
  return { ok: true };
}

export async function hapusTugasApp(id: number): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid data" };
  await hapusTugas(id);
  refresh();
  return { ok: true };
}
