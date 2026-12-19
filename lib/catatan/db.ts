import { db, must } from "../supabase.ts";
import { addDays } from "../time.ts";
import { ambilTag, kejadianBerikut, selisihHari, tanggalValid, type Ulang } from "./waktu.ts";

// Tabel dari SQL 024. Kalau belum dijalankan, pembacaan mengembalikan kosong dan `catatanSiap()` bernilai false.

export type JenisNote = "note" | "idea" | "quote";
export const JENIS_NOTE: JenisNote[] = ["note", "idea", "quote"];

export type Note = { id: number; kind: JenisNote; body: string; tags: string[]; pinned: boolean; archived: boolean; source: "app" | "telegram"; createdAt: string; updatedAt: string };
export type Jurnal = { id: number; date: string; mood: number | null; highlight: string; grateful: string; body: string; tomorrow: string };
export type Reminder = { id: number; title: string; note: string; date: string; time: string | null; repeat: Ulang; alerts: number[]; done: boolean };

type NoteRow = { id: number; kind: JenisNote; body: string; tags: string[]; pinned: boolean; archived: boolean; source: "app" | "telegram"; created_at: string; updated_at: string };
const toNote = (r: NoteRow): Note => ({ id: r.id, kind: r.kind, body: r.body, tags: r.tags ?? [], pinned: r.pinned, archived: r.archived, source: r.source, createdAt: r.created_at, updatedAt: r.updated_at });

type JurnalRow = { id: number; entry_date: string; mood: number | null; highlight: string; grateful: string; body: string; tomorrow: string };
const toJurnal = (r: JurnalRow): Jurnal => ({ id: r.id, date: r.entry_date, mood: r.mood, highlight: r.highlight, grateful: r.grateful, body: r.body, tomorrow: r.tomorrow });

type ReminderRow = { id: number; title: string; note: string; remind_date: string; remind_time: string | null; repeat: Ulang; alerts: number[]; is_done: boolean };
const toReminder = (r: ReminderRow): Reminder => ({ id: r.id, title: r.title, note: r.note, date: r.remind_date, time: r.remind_time ? r.remind_time.slice(0, 5) : null, repeat: r.repeat, alerts: r.alerts ?? [], done: r.is_done });

export const TABEL_HILANG = /does not exist|schema cache|Could not find the table|relation .* does not exist/i;

/** Jalankan pembacaan; kalau tabelnya belum ada (SQL belum dijalankan) kembalikan `kosong`. */
export async function baca<T>(fn: () => Promise<T>, kosong: T): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (TABEL_HILANG.test(String(e))) return kosong;
    throw e;
  }
}

export async function catatanSiap(): Promise<boolean> {
  const { error } = await db().from("notes").select("id").limit(1);
  return !error;
}

// ---------- Notes ----------

export async function listNotes(opsi: { jenis?: JenisNote; q?: string; tag?: string; arsip?: boolean; pinned?: boolean; limit?: number } = {}): Promise<Note[]> {
  return baca(async () => {
    let q = db().from("notes").select("*").eq("archived", !!opsi.arsip);
    if (opsi.jenis) q = q.eq("kind", opsi.jenis);
    if (opsi.pinned) q = q.eq("pinned", true);
    if (opsi.tag) q = q.contains("tags", [opsi.tag.toLowerCase()]);
    const kata = opsi.q?.trim().replace(/[%,()]/g, " ").replace(/_/g, "\\_");
    if (kata) q = q.ilike("body", `%${kata}%`);
    const rows = must(await q.order("pinned", { ascending: false }).order("created_at", { ascending: false }).limit(opsi.limit ?? 80)) as NoteRow[];
    return rows.map(toNote);
  }, []);
}

export async function tambahNote(i: { kind: JenisNote; body: string; source?: "app" | "telegram" }): Promise<Note> {
  const body = i.body.trim();
  const row = must(await db().from("notes").insert({ kind: i.kind, body, tags: ambilTag(body), source: i.source ?? "app" }).select("*").single()) as NoteRow;
  return toNote(row);
}

export async function ubahNote(id: number, patch: { kind?: JenisNote; body?: string }): Promise<void> {
  const set: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.kind) set.kind = patch.kind;
  if (patch.body !== undefined) {
    set.body = patch.body.trim();
    set.tags = ambilTag(patch.body);
  }
  must(await db().from("notes").update(set).eq("id", id));
}

export async function setPin(id: number, pinned: boolean): Promise<void> {
  must(await db().from("notes").update({ pinned }).eq("id", id));
}

export async function setArsip(id: number, archived: boolean): Promise<void> {
  must(await db().from("notes").update({ archived, ...(archived ? { pinned: false } : {}) }).eq("id", id));
}

export async function hapusNote(id: number): Promise<void> {
  must(await db().from("notes").delete().eq("id", id));
}

/** Tag yang dipakai (catatan tidak diarsipkan), terbanyak dulu. */
export async function daftarTag(): Promise<{ tag: string; jumlah: number }[]> {
  return baca(async () => {
    const rows = must(await db().from("notes").select("tags").eq("archived", false).limit(1000)) as { tags: string[] }[];
    const hitung = new Map<string, number>();
    for (const r of rows) for (const t of r.tags ?? []) hitung.set(t, (hitung.get(t) ?? 0) + 1);
    return [...hitung].map(([tag, jumlah]) => ({ tag, jumlah })).sort((a, b) => b.jumlah - a.jumlah || a.tag.localeCompare(b.tag)).slice(0, 20);
  }, []);
}

/** Satu catatan lama (≥ 7 hari) buat "muncul lagi"; pilihannya tetap sama sepanjang hari. */
export async function catatanKenangan(today: string): Promise<Note | null> {
  return baca(async () => {
    const batas = `${addDays(today, -7)}T00:00:00Z`;
    const rows = must(await db().from("notes").select("*").eq("archived", false).lt("created_at", batas).order("id").limit(500)) as NoteRow[];
    if (rows.length === 0) return null;
    const n = Number(today.replaceAll("-", ""));
    return toNote(rows[n % rows.length]);
  }, null);
}

export async function hitungNote(): Promise<number> {
  return baca(async () => {
    const { count, error } = await db().from("notes").select("id", { count: "exact", head: true }).eq("archived", false);
    if (error) throw new Error(error.message);
    return count ?? 0;
  }, 0);
}

// ---------- Jurnal ----------

export async function ambilJurnal(date: string): Promise<Jurnal | null> {
  return baca(async () => {
    const r = must(await db().from("journal_entries").select("*").eq("entry_date", date).maybeSingle()) as JurnalRow | null;
    return r ? toJurnal(r) : null;
  }, null);
}

export async function listJurnal(limit = 30): Promise<Jurnal[]> {
  return baca(async () => {
    const rows = must(await db().from("journal_entries").select("*").order("entry_date", { ascending: false }).limit(limit)) as JurnalRow[];
    return rows.map(toJurnal);
  }, []);
}

/** Tanggal jurnal 120 hari terakhir (buat runtutan). */
export async function tanggalJurnal(today: string): Promise<string[]> {
  return baca(async () => {
    const rows = must(await db().from("journal_entries").select("entry_date").gte("entry_date", addDays(today, -120)).limit(200)) as { entry_date: string }[];
    return rows.map((r) => r.entry_date);
  }, []);
}

export type IsiJurnal = { mood: number | null; highlight: string; grateful: string; body: string; tomorrow: string };

/** Simpan jurnal sehari (satu entri per tanggal). Semua kosong = hapus entri itu. */
export async function simpanJurnal(date: string, isi: IsiJurnal): Promise<void> {
  const kosong = isi.mood == null && !isi.highlight.trim() && !isi.grateful.trim() && !isi.body.trim() && !isi.tomorrow.trim();
  if (kosong) {
    must(await db().from("journal_entries").delete().eq("entry_date", date));
    return;
  }
  must(
    await db().from("journal_entries").upsert(
      { entry_date: date, mood: isi.mood, highlight: isi.highlight.trim(), grateful: isi.grateful.trim(), body: isi.body.trim(), tomorrow: isi.tomorrow.trim(), updated_at: new Date().toISOString() },
      { onConflict: "entry_date" },
    ),
  );
}

/** Tambah teks ke tulisan bebas jurnal hari itu (dari bot). */
export async function tambahKeJurnal(date: string, teks: string): Promise<void> {
  const ada = await ambilJurnal(date);
  const isi: IsiJurnal = ada
    ? { mood: ada.mood, highlight: ada.highlight, grateful: ada.grateful, body: ada.body ? `${ada.body}\n\n${teks.trim()}` : teks.trim(), tomorrow: ada.tomorrow }
    : { mood: null, highlight: "", grateful: "", body: teks.trim(), tomorrow: "" };
  await simpanJurnal(date, isi);
}

// ---------- Pengingat ----------

export async function listReminders(opsi: { selesai?: boolean } = {}): Promise<Reminder[]> {
  return baca(async () => {
    let q = db().from("reminders").select("*");
    if (opsi.selesai != null) q = q.eq("is_done", opsi.selesai);
    const rows = must(await q.order("remind_date").order("remind_time", { nullsFirst: true }).limit(300)) as ReminderRow[];
    return rows.map(toReminder);
  }, []);
}

export type InputReminder = { title: string; note?: string; date: string; time?: string | null; repeat?: Ulang; alerts?: number[] };

export function rapikanAlerts(a: number[] | undefined): number[] {
  const bersih = [...new Set((a ?? [1, 0]).map((n) => Math.round(n)).filter((n) => n >= 0 && n <= 30))].sort((x, y) => y - x);
  return bersih.length > 0 ? bersih : [0];
}

export async function tambahReminder(i: InputReminder): Promise<Reminder> {
  if (!tanggalValid(i.date)) throw new Error("Invalid date");
  const row = must(
    await db().from("reminders").insert({ title: i.title.trim().slice(0, 200), note: (i.note ?? "").trim().slice(0, 1000), remind_date: i.date, remind_time: i.time || null, repeat: i.repeat ?? "none", alerts: rapikanAlerts(i.alerts) }).select("*").single(),
  ) as ReminderRow;
  return toReminder(row);
}

export async function tandaiSelesai(id: number, done: boolean): Promise<void> {
  must(await db().from("reminders").update({ is_done: done }).eq("id", id));
}

export async function hapusReminder(id: number): Promise<void> {
  must(await db().from("reminders").delete().eq("id", id));
}

/** Geser tanggal pengingat n hari (dari hari ini kalau sudah lewat). */
export async function geserReminder(id: number, hari: number, today: string): Promise<void> {
  const r = must(await db().from("reminders").select("remind_date").eq("id", id).maybeSingle()) as { remind_date: string } | null;
  if (!r) return;
  const dasar = r.remind_date < today ? today : r.remind_date;
  must(await db().from("reminders").update({ remind_date: addDays(dasar, hari), is_done: false }).eq("id", id));
}

export async function ambilReminder(id: number): Promise<Reminder | null> {
  return baca(async () => {
    const r = must(await db().from("reminders").select("*").eq("id", id).maybeSingle()) as ReminderRow | null;
    return r ? toReminder(r) : null;
  }, null);
}

export async function logTerkirim(ids: number[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  return baca(async () => {
    const rows = must(await db().from("reminder_log").select("reminder_id,occurrence,alert_days").in("reminder_id", ids)) as { reminder_id: number; occurrence: string; alert_days: number }[];
    return new Set(rows.map((r) => `${r.reminder_id}|${r.occurrence}|${r.alert_days}`));
  }, new Set<string>());
}

export async function catatTerkirim(reminderId: number, occurrence: string, alertDays: number): Promise<void> {
  await db().from("reminder_log").upsert({ reminder_id: reminderId, occurrence, alert_days: alertDays }, { onConflict: "reminder_id,occurrence,alert_days", ignoreDuplicates: true });
}

/** Kejadian berikutnya + berapa hari lagi, buat daftar. */
export function infoKejadian(r: Reminder, today: string): { tanggal: string; hariLagi: number; terlewat: boolean } {
  const tanggal = kejadianBerikut(r.date, r.repeat, today);
  const hariLagi = selisihHari(today, tanggal);
  return { tanggal, hariLagi, terlewat: hariLagi < 0 && !r.done };
}

// ---------- Pengaturan ----------

export async function nudgeJurnalNyala(): Promise<boolean> {
  return baca(async () => {
    const r = must(await db().from("notes_settings").select("journal_nudge").eq("id", 1).maybeSingle()) as { journal_nudge: boolean } | null;
    return r?.journal_nudge ?? true;
  }, false);
}

export async function aturNudgeJurnal(nyala: boolean): Promise<void> {
  must(await db().from("notes_settings").upsert({ id: 1, journal_nudge: nyala }, { onConflict: "id" }));
}

/** Angka Notes untuk review mingguan: jumlah catatan baru, hari jurnal terisi, dan rata-rata mood. */
export async function statistikCatatan(dari: string, sampai: string): Promise<{ catatanBaru: number; hariJurnal: number; rataMood: number | null }> {
  return baca(async () => {
    const awal = `${dari}T00:00:00+07:00`;
    const akhir = `${addDays(sampai, 1)}T00:00:00+07:00`;
    const { count, error } = await db().from("notes").select("id", { count: "exact", head: true }).gte("created_at", awal).lt("created_at", akhir);
    if (error) throw new Error(error.message);
    const rows = must(await db().from("journal_entries").select("mood").gte("entry_date", dari).lte("entry_date", sampai)) as { mood: number | null }[];
    const mood = rows.map((r) => r.mood).filter((m): m is number => m != null);
    return { catatanBaru: count ?? 0, hariJurnal: rows.length, rataMood: mood.length ? Math.round((mood.reduce((a, b) => a + b, 0) / mood.length) * 10) / 10 : null };
  }, { catatanBaru: 0, hariJurnal: 0, rataMood: null });
}
