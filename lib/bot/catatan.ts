import {
  ambilJurnal, ambilReminder, catatTerkirim, catatanSiap, geserReminder, hapusReminder, listNotes, listReminders, logTerkirim, nudgeJurnalNyala,
  simpanJurnal, tambahKeJurnal, tambahNote, tambahReminder, tandaiSelesai, infoKejadian, type JenisNote, type Reminder,
} from "../catatan/db.ts";
import { bacaKapan, kapanTeks, perluDikirim, type Ulang } from "../catatan/waktu.ts";
import type { Keyboard } from "../telegram.ts";
import { jamWIB, tglPendek, tglSingkat, todayWIB } from "../time.ts";
import type { Ctx } from "./handlers.ts";
import { APP_URL } from "./pagi.ts";

// Notes di Telegram: /note /idea /quote /remind /reminders /journal /notes, tombol pengingat,
// kiriman pengingat pagi, dan colekan jurnal malam. Semua angka/tanggal dihitung kode.

const BELUM_SIAP = "Notes isn’t set up yet: run supabase/024_catatan.sql in Supabase first.";

const NAMA_JENIS: Record<JenisNote, string> = { note: "Note", idea: "Idea", quote: "Quote" };

function ringkas(teks: string, maks = 80): string {
  const satu = teks.replace(/\s+/g, " ").trim();
  return satu.length > maks ? `${satu.slice(0, maks - 1)}…` : satu;
}

// ---------- Catatan ----------

export async function perintahNote(ctx: Ctx, kind: JenisNote, teks: string): Promise<void> {
  if (!teks.trim()) {
    await ctx.send(`Send it with the text, e.g. /${kind} a hook for the next reel #content`);
    return;
  }
  if (teks.length > 5000) return void (await ctx.send("That’s too long (5000 characters max)."));
  if (!(await catatanSiap())) return void (await ctx.send(BELUM_SIAP));
  const n = await tambahNote({ kind, body: teks, source: "telegram" });
  await ctx.send(`Saved as ${NAMA_JENIS[n.kind].toLowerCase()}${n.tags.length ? ` (${n.tags.map((t) => `#${t}`).join(" ")})` : ""}.`, [[{ text: "Open Notes", url: `${APP_URL}/catatan/notes` }]]);
}

export async function perintahNotes(ctx: Ctx): Promise<void> {
  if (!(await catatanSiap())) return void (await ctx.send(BELUM_SIAP));
  const list = await listNotes({ limit: 6 });
  if (list.length === 0) return void (await ctx.send("No notes yet. Try /note your first thought."));
  const baris = list.map((n) => `• ${n.pinned ? "(pinned) " : ""}${NAMA_JENIS[n.kind]}: ${ringkas(n.body)}`);
  await ctx.send(["Latest notes:", ...baris].join("\n"), [[{ text: "Open Notes", url: `${APP_URL}/catatan/notes` }]]);
}

// ---------- Pengingat ----------

const PETUNJUK_REMIND = [
  "Tell me when and what, e.g.",
  "/remind tomorrow pay the electricity bill",
  "/remind 25 dec 14:00 family lunch",
  "/remind fri call the dentist",
  "/remind +2w renew passport",
  "I remind you the day before and on the day. Add 'weekly', 'monthly' or 'yearly' at the end to repeat (e.g. /remind 5 jan birthday yearly).",
].join("\n");

export async function perintahRemind(ctx: Ctx, today: string, teks: string): Promise<void> {
  if (!teks.trim()) return void (await ctx.send(PETUNJUK_REMIND));
  if (!(await catatanSiap())) return void (await ctx.send(BELUM_SIAP));
  const kapan = bacaKapan(teks, today);
  if (!kapan) return void (await ctx.send(`I couldn’t find a date at the start.\n\n${PETUNJUK_REMIND}`));
  let judul = kapan.sisa;
  let ulang: Ulang = "none";
  const m = judul.match(/\s+(weekly|monthly|yearly|mingguan|bulanan|tahunan)$/i);
  if (m) {
    const k = m[1].toLowerCase();
    ulang = k.startsWith("week") || k === "mingguan" ? "weekly" : k.startsWith("month") || k === "bulanan" ? "monthly" : "yearly";
    judul = judul.slice(0, m.index).trim();
  }
  if (!judul) return void (await ctx.send(`What should I remind you about?\n\n${PETUNJUK_REMIND}`));
  if (kapan.tanggal < today) return void (await ctx.send("That date has already passed."));
  if (kapan.jam && kapan.tanggal === today && kapan.jam < jamWIB()) return void (await ctx.send("That time has already passed today."));

  const r = await tambahReminder({ title: judul, date: kapan.tanggal, time: kapan.jam, repeat: ulang });
  const kapanLabel = kapanTeks(r.date, today);
  const jadwal = `${r.date === today ? "I’ll remind you today only." : "I’ll remind you the day before and on the day, in the morning."}${r.time ? ` I’ll also ping you at ${r.time}.` : ""}`;
  await ctx.send(
    `Got it: "${r.title}" on ${tglPendek(r.date)}${r.time ? ` at ${r.time}` : ""}${kapanLabel ? ` (${kapanLabel})` : ""}${ulang !== "none" ? `, repeats ${ulang}` : ""}.\n${jadwal}`,
    [[{ text: "Open Reminders", url: `${APP_URL}/catatan/pengingat` }]],
  );
}

function barisReminder(r: Reminder, today: string): string {
  const info = infoKejadian(r, today);
  const k = kapanTeks(info.tanggal, today);
  return `• ${r.title} — ${tglPendek(info.tanggal)}${r.time ? ` ${r.time}` : ""}${k ? ` (${k})` : ""}${r.repeat !== "none" ? ` · ${r.repeat}` : ""}`;
}

export async function perintahReminders(ctx: Ctx, today: string): Promise<void> {
  if (!(await catatanSiap())) return void (await ctx.send(BELUM_SIAP));
  const aktif = (await listReminders({ selesai: false })).sort((a, b) => (infoKejadian(a, today).tanggal < infoKejadian(b, today).tanggal ? -1 : 1));
  if (aktif.length === 0) return void (await ctx.send("No upcoming reminders. Add one: /remind tomorrow call mom"));
  const tampil = aktif.slice(0, 10);
  const tombol: Keyboard = tampil.filter((r) => r.repeat === "none").slice(0, 6).map((r) => [{ text: `Done: ${ringkas(r.title, 24)}`, data: `rm:d:${r.id}` }]);
  tombol.push([{ text: "Open Reminders", url: `${APP_URL}/catatan/pengingat` }]);
  await ctx.send(["Upcoming reminders:", ...tampil.map((r) => barisReminder(r, today)), ...(aktif.length > tampil.length ? [`…and ${aktif.length - tampil.length} more in the app`] : [])].join("\n"), tombol);
}

/** Tombol "rm:...", "jn:...". true kalau milik fitur ini. */
export async function callbackCatatan(ctx: Ctx, today: string, data: string): Promise<boolean> {
  const balas = async (teks: string) => (ctx.edit ? ctx.edit(teks) : ctx.send(teks));
  const rm = data.match(/^rm:(d|s|u):(\d+)(?::(\d+))?$/);
  if (rm) {
    const id = Number(rm[2]);
    const r = await ambilReminder(id);
    if (!r) {
      await balas("That reminder no longer exists.");
      return true;
    }
    if (rm[1] === "d") {
      await tandaiSelesai(id, true);
      await balas(`Done: ${r.title}. Nice.`);
    } else if (rm[1] === "u") {
      await tandaiSelesai(id, false);
      await balas(`Back on the list: ${r.title}.`);
    } else {
      await geserReminder(id, Number(rm[3] ?? 1), today);
      const baru = await ambilReminder(id);
      await balas(`Moved "${r.title}" to ${baru ? tglPendek(baru.date) : "later"}.`);
    }
    return true;
  }
  const mood = data.match(/^jn:m:([1-5])$/);
  if (mood) {
    const ada = await ambilJurnal(today);
    await simpanJurnal(today, { mood: Number(mood[1]), highlight: ada?.highlight ?? "", grateful: ada?.grateful ?? "", body: ada?.body ?? "", tomorrow: ada?.tomorrow ?? "" });
    await balas(`Mood ${mood[1]}/5 saved. Add more with /journal your thoughts, or open the app.`);
    return true;
  }
  return false;
}

/**
 * Pengingat pagi: kirim semua yang jatuh tempo (H-1, hari-H, dst) dalam satu pesan.
 * Mengembalikan jumlah pengingat yang dikirim.
 */
export async function kirimPengingat(ctx: Ctx, today: string = todayWIB()): Promise<number> {
  if (!(await catatanSiap())) return 0;
  const aktif = await listReminders({ selesai: false });
  if (aktif.length === 0) return 0;
  const log = await logTerkirim(aktif.map((r) => r.id));
  const kelompok = new Map<number, { r: Reminder; occurrence: string; alertDays: number }[]>();
  for (const r of aktif) {
    const sudah = new Set([...log].filter((k) => k.startsWith(`${r.id}|`)).map((k) => k.slice(String(r.id).length + 1)));
    for (const d of perluDikirim({ id: r.id, remind_date: r.date, repeat: r.repeat, alerts: r.alerts, is_done: r.done }, today, sudah)) {
      const arr = kelompok.get(d.alertDays) ?? [];
      arr.push({ r, ...d });
      kelompok.set(d.alertDays, arr);
    }
  }
  if (kelompok.size === 0) return 0;

  const lines: string[] = ["Reminders"];
  const tombol: Keyboard = [];
  const judulKelompok = (a: number) => (a === 0 ? "Today" : a === 1 ? "Tomorrow" : a === -1 ? "Missed" : `In ${a} days`);
  let jumlah = 0;
  for (const a of [0, 1, 2, 3, 4, 5, 6, 7, 14, 30, -1].filter((x) => kelompok.has(x)).concat([...kelompok.keys()].filter((k) => ![0, 1, 2, 3, 4, 5, 6, 7, 14, 30, -1].includes(k)))) {
    lines.push("", `${judulKelompok(a)}:`);
    for (const { r, occurrence } of kelompok.get(a)!) {
      lines.push(`• ${r.title}${a === -1 || a > 1 ? ` (${tglPendek(occurrence)})` : ""}${r.time && a >= 0 ? `, ${r.time}` : ""}${r.note ? `\n  ${ringkas(r.note, 120)}` : ""}`);
      if (r.repeat === "none" && tombol.length < 6) {
        tombol.push([
          { text: `Done: ${ringkas(r.title, 20)}`, data: `rm:d:${r.id}` },
          { text: "+1 day", data: `rm:s:${r.id}:1` },
        ]);
      }
      jumlah++;
    }
  }
  tombol.push([{ text: "Open Reminders", url: `${APP_URL}/catatan/pengingat` }]);
  await ctx.send(lines.join("\n"), tombol);
  for (const arr of kelompok.values()) for (const d of arr) await catatTerkirim(d.r.id, d.occurrence, d.alertDays);
  return jumlah;
}

// ---------- Jurnal ----------

export async function perintahJournal(ctx: Ctx, today: string, teks: string): Promise<void> {
  if (!(await catatanSiap())) return void (await ctx.send(BELUM_SIAP));
  if (!teks.trim()) {
    const j = await ambilJurnal(today);
    await ctx.send(j ? "You already have a journal entry today. Add more with /journal your thoughts, or edit it in the app." : "Nothing in today’s journal yet. Write with /journal how was your day, or tap a mood below.", [
      [1, 2, 3, 4, 5].map((n) => ({ text: String(n), data: `jn:m:${n}` })),
      [{ text: "Open Journal", url: `${APP_URL}/catatan/jurnal` }],
    ]);
    return;
  }
  if (teks.length > 5000) return void (await ctx.send("That’s too long (5000 characters max)."));
  await tambahKeJurnal(today, teks);
  await ctx.send("Added to today’s journal.", [[{ text: "Open Journal", url: `${APP_URL}/catatan/jurnal` }]]);
}

/** Colekan malam: kalau jurnal hari ini masih kosong. true kalau pesan terkirim. */
export async function colekJurnal(ctx: Ctx, today: string = todayWIB()): Promise<boolean> {
  if (!(await catatanSiap()) || !(await nudgeJurnalNyala())) return false;
  if (await ambilJurnal(today)) return false;
  await ctx.send(`Journal time (${tglSingkat(today)}). How was your day? Tap a mood, then write a line or two in the app, or reply with /journal your thoughts.`, [
    [1, 2, 3, 4, 5].map((n) => ({ text: String(n), data: `jn:m:${n}` })),
    [{ text: "Open Journal", url: `${APP_URL}/catatan/jurnal` }],
  ]);
  return true;
}
