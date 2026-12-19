import { baca } from "../catatan/db.ts";
import { addDays } from "../time.ts";
import { db, must } from "../supabase.ts";

// Tasks (to-do). Tabel dari SQL 025; kalau belum dijalankan, pembacaan mengembalikan kosong.

export type Prioritas = "normal" | "high";
export type Tugas = { id: number; title: string; note: string; priority: Prioritas; date: string | null; time: string | null; done: boolean; doneAt: string | null; pingFor: string | null };

type Row = { id: number; title: string; note: string; priority: Prioritas; due_date: string | null; due_time: string | null; is_done: boolean; done_at: string | null; ping_for: string | null };
const toTugas = (r: Row): Tugas => ({ id: r.id, title: r.title, note: r.note, priority: r.priority, date: r.due_date, time: r.due_time ? r.due_time.slice(0, 5) : null, done: r.is_done, doneAt: r.done_at, pingFor: r.ping_for });

export async function tugasSiap(): Promise<boolean> {
  const { error } = await db().from("tasks").select("id").limit(1);
  return !error;
}

export async function listTugas(opsi: { selesai: boolean; limit?: number }): Promise<Tugas[]> {
  return baca(async () => {
    const q = db().from("tasks").select("*").eq("is_done", opsi.selesai);
    const rows = must(
      opsi.selesai
        ? await q.order("done_at", { ascending: false, nullsFirst: false }).limit(opsi.limit ?? 20)
        : await q.order("due_date", { nullsFirst: false }).order("due_time", { nullsFirst: false }).order("id").limit(opsi.limit ?? 300),
    ) as Row[];
    return rows.map(toTugas);
  }, []);
}

export type InputTugas = { title: string; note?: string; priority?: Prioritas; date?: string | null; time?: string | null; source?: "app" | "telegram" };

export async function tambahTugas(i: InputTugas): Promise<Tugas> {
  const row = must(
    await db().from("tasks").insert({
      title: i.title.trim().slice(0, 200), note: (i.note ?? "").trim().slice(0, 1000), priority: i.priority ?? "normal",
      due_date: i.date || null, due_time: i.date && i.time ? i.time : null, source: i.source ?? "app",
    }).select("*").single(),
  ) as Row;
  return toTugas(row);
}

export async function ambilTugas(id: number): Promise<Tugas | null> {
  return baca(async () => {
    const r = must(await db().from("tasks").select("*").eq("id", id).maybeSingle()) as Row | null;
    return r ? toTugas(r) : null;
  }, null);
}

export async function selesaiTugas(id: number, done: boolean): Promise<void> {
  must(await db().from("tasks").update({ is_done: done, done_at: done ? new Date().toISOString() : null }).eq("id", id));
}

export async function hapusTugas(id: number): Promise<void> {
  must(await db().from("tasks").delete().eq("id", id));
}

/** Pindah tenggat ke besok (atau +1 hari dari tenggat kalau masih di masa depan). Tugas tanpa tanggal dapat tanggal besok. */
export async function tundaTugas(id: number, today: string): Promise<string | null> {
  const t = await ambilTugas(id);
  if (!t) return null;
  const dasar = t.date && t.date > today ? t.date : today;
  const baru = addDays(dasar, 1);
  must(await db().from("tasks").update({ due_date: baru, is_done: false, done_at: null }).eq("id", id));
  return baru;
}

export async function setPrioritas(id: number, p: Prioritas): Promise<void> {
  must(await db().from("tasks").update({ priority: p }).eq("id", id));
}

/** Tugas terbuka dengan tenggat hari ini yang jamnya sudah lewat dan belum di-ping. */
export async function tugasUntukPing(today: string, sekarang: string): Promise<Tugas[]> {
  return baca(async () => {
    const rows = must(await db().from("tasks").select("*").eq("is_done", false).eq("due_date", today).not("due_time", "is", null).order("due_time")) as Row[];
    return rows.map(toTugas).filter((t) => t.time! <= sekarang && t.pingFor !== `${t.date} ${t.time}`);
  }, []);
}

export async function catatPingTugas(id: number, tanggal: string, jam: string): Promise<void> {
  await db().from("tasks").update({ ping_for: `${tanggal} ${jam}` }).eq("id", id);
}

/** Angka mingguan buat review: selesai di rentang, dibuat di rentang, dan yang masih terbuka. */
export async function statistikTugas(dari: string, sampai: string, today: string): Promise<{ selesai: number; dibuat: number; terbuka: number; terlewat: number; tanpaTanggal: number }> {
  return baca(async () => {
    const awal = `${dari}T00:00:00+07:00`;
    const akhir = `${addDays(sampai, 1)}T00:00:00+07:00`;
    const hitung = async (q: PromiseLike<{ count: number | null; error: { message: string } | null }>) => {
      const { count, error } = await q;
      if (error) throw new Error(error.message);
      return count ?? 0;
    };
    const t = () => db().from("tasks").select("id", { count: "exact", head: true });
    const [selesai, dibuat, terbuka, terlewat, tanpaTanggal] = await Promise.all([
      hitung(t().eq("is_done", true).gte("done_at", awal).lt("done_at", akhir)),
      hitung(t().gte("created_at", awal).lt("created_at", akhir)),
      hitung(t().eq("is_done", false)),
      hitung(t().eq("is_done", false).lt("due_date", today)),
      hitung(t().eq("is_done", false).is("due_date", null)),
    ]);
    return { selesai, dibuat, terbuka, terlewat, tanpaTanggal };
  }, { selesai: 0, dibuat: 0, terbuka: 0, terlewat: 0, tanpaTanggal: 0 });
}
