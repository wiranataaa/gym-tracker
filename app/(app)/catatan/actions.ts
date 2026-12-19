"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth.ts";
import {
  aturNudgeJurnal, geserReminder, hapusNote, hapusReminder, JENIS_NOTE, rapikanAlerts, setArsip, setPin, simpanJurnal, tambahNote, tambahReminder,
  tandaiSelesai, ubahNote, type JenisNote,
} from "@/lib/catatan/db.ts";
import { tanggalValid, type Ulang } from "@/lib/catatan/waktu.ts";
import { jamWIB, todayWIB } from "@/lib/time.ts";

type Result = { ok: true } | { ok: false; error: string };

const refresh = () => {
  for (const p of ["/catatan", "/catatan/notes", "/catatan/jurnal", "/catatan/pengingat"]) revalidatePath(p);
};
const validId = (n: number) => Number.isInteger(n) && n > 0;
const jenisOk = (k: string): k is JenisNote => (JENIS_NOTE as string[]).includes(k);

// ---------- Notes ----------

export async function simpanNoteApp(kind: string, body: string): Promise<Result> {
  await requireOwner();
  const isi = (body ?? "").trim();
  if (!isi) return { ok: false, error: "Write something first" };
  if (isi.length > 5000) return { ok: false, error: "Too long (5000 characters max)" };
  if (!jenisOk(kind)) return { ok: false, error: "Invalid type" };
  await tambahNote({ kind, body: isi, source: "app" });
  refresh();
  return { ok: true };
}

export async function ubahNoteApp(id: number, kind: string, body: string): Promise<Result> {
  await requireOwner();
  const isi = (body ?? "").trim();
  if (!validId(id) || !jenisOk(kind)) return { ok: false, error: "Invalid data" };
  if (!isi) return { ok: false, error: "A note can’t be empty. Delete it instead." };
  if (isi.length > 5000) return { ok: false, error: "Too long (5000 characters max)" };
  await ubahNote(id, { kind, body: isi });
  refresh();
  return { ok: true };
}

export async function pinNoteApp(id: number, pinned: boolean): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid data" };
  await setPin(id, !!pinned);
  refresh();
  return { ok: true };
}

export async function arsipNoteApp(id: number, archived: boolean): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid data" };
  await setArsip(id, !!archived);
  refresh();
  return { ok: true };
}

export async function hapusNoteApp(id: number): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid data" };
  await hapusNote(id);
  refresh();
  return { ok: true };
}

// ---------- Jurnal ----------

export async function simpanJurnalApp(date: string, isi: { mood: number | null; highlight: string; grateful: string; body: string; tomorrow: string }): Promise<Result> {
  await requireOwner();
  const hariIni = todayWIB();
  if (!tanggalValid(date) || date > hariIni) return { ok: false, error: "Pick today or an earlier date" };
  if (isi.mood != null && !(Number.isInteger(isi.mood) && isi.mood >= 1 && isi.mood <= 5)) return { ok: false, error: "Invalid mood" };
  for (const v of [isi.highlight, isi.grateful, isi.tomorrow]) if ((v ?? "").length > 500) return { ok: false, error: "One of the short fields is too long (500 characters max)" };
  if ((isi.body ?? "").length > 8000) return { ok: false, error: "The free writing is too long (8000 characters max)" };
  await simpanJurnal(date, { mood: isi.mood, highlight: isi.highlight ?? "", grateful: isi.grateful ?? "", body: isi.body ?? "", tomorrow: isi.tomorrow ?? "" });
  refresh();
  return { ok: true };
}

export async function aturNudgeApp(nyala: boolean): Promise<Result> {
  await requireOwner();
  await aturNudgeJurnal(!!nyala);
  refresh();
  return { ok: true };
}

// ---------- Pengingat ----------

export async function tambahReminderApp(input: { title: string; note: string; date: string; time: string; repeat: string; alerts: number[] }): Promise<Result> {
  await requireOwner();
  const title = (input.title ?? "").trim();
  if (!title) return { ok: false, error: "What should I remind you about?" };
  if (title.length > 200) return { ok: false, error: "Title too long (200 characters max)" };
  if (!tanggalValid(input.date)) return { ok: false, error: "Pick a date" };
  if (input.date < todayWIB()) return { ok: false, error: "That date has already passed" };
  if (input.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time)) return { ok: false, error: "Invalid time" };
  if (input.time && input.date === todayWIB() && input.time < jamWIB()) return { ok: false, error: "That time has already passed today" };
  if (!["none", "weekly", "monthly", "yearly"].includes(input.repeat)) return { ok: false, error: "Invalid repeat" };
  await tambahReminder({ title, note: input.note ?? "", date: input.date, time: input.time || null, repeat: input.repeat as Ulang, alerts: rapikanAlerts(input.alerts) });
  refresh();
  return { ok: true };
}

export async function selesaiReminderApp(id: number, done: boolean): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid data" };
  await tandaiSelesai(id, !!done);
  refresh();
  return { ok: true };
}

export async function hapusReminderApp(id: number): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid data" };
  await hapusReminder(id);
  refresh();
  return { ok: true };
}

export async function geserReminderApp(id: number, hari: number): Promise<Result> {
  await requireOwner();
  if (!validId(id) || ![1, 7].includes(hari)) return { ok: false, error: "Invalid data" };
  await geserReminder(id, hari, todayWIB());
  refresh();
  return { ok: true };
}

