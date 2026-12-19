import { bacaKapan, kapanTeks } from "../catatan/waktu.ts";
import { ambilTugas, listTugas, selesaiTugas, tambahTugas, tugasSiap, tundaTugas, type Tugas } from "../tugas/db.ts";
import type { Keyboard } from "../telegram.ts";
import { jamWIB, tglPendek, todayWIB } from "../time.ts";
import type { Ctx } from "./handlers.ts";
import { APP_URL } from "./pagi.ts";

// Tasks di Telegram: /todo, /tasks, tombol Done / tunda, dan daftar tugas di pesan pagi.

const BELUM_SIAP = "Tasks isn’t set up yet: run supabase/025_tugas.sql in Supabase first.";

function ringkas(teks: string, maks = 24): string {
  const satu = teks.replace(/\s+/g, " ").trim();
  return satu.length > maks ? `${satu.slice(0, maks - 1)}…` : satu;
}

const PETUNJUK = [
  "Add a task, e.g.",
  "/todo buy a charging cable",
  "/todo fri call the dentist",
  "/todo today 15:00 send the invoice (I ping you at 15:00)",
  "Start with ! for high priority: /todo ! renew passport",
].join("\n");

function baris(t: Tugas, today: string): string {
  const k = t.date ? kapanTeks(t.date, today) || tglPendek(t.date) : "";
  return `• ${t.priority === "high" ? "(high) " : ""}${t.title}${t.date ? ` — ${k}${t.time ? ` ${t.time}` : ""}` : ""}`;
}

export async function perintahTodo(ctx: Ctx, today: string, teks: string): Promise<void> {
  let isi = teks.trim();
  if (!isi) return void (await ctx.send(PETUNJUK));
  if (!(await tugasSiap())) return void (await ctx.send(BELUM_SIAP));

  let priority: "normal" | "high" = "normal";
  if (isi.startsWith("!")) {
    priority = "high";
    isi = isi.slice(1).trim();
  }
  const kapan = bacaKapan(isi, today);
  const judul = (kapan ? kapan.sisa : isi).trim();
  if (!judul) return void (await ctx.send(`What is the task?\n\n${PETUNJUK}`));
  if (judul.length > 200) return void (await ctx.send("That’s too long (200 characters max)."));
  if (kapan && kapan.tanggal < today) return void (await ctx.send("That date has already passed."));
  if (kapan?.jam && kapan.tanggal === today && kapan.jam < jamWIB()) return void (await ctx.send("That time has already passed today."));

  const t = await tambahTugas({ title: judul, priority, date: kapan?.tanggal ?? null, time: kapan?.jam ?? null, source: "telegram" });
  const kapanLabel = t.date ? `${kapanTeks(t.date, today) || tglPendek(t.date)}${t.time ? ` at ${t.time}` : ""}` : "no date";
  await ctx.send(`Added: ${t.title} (${kapanLabel}${priority === "high" ? ", high priority" : ""}).${t.time ? `\nI’ll ping you at ${t.time}.` : ""}`, [
    [{ text: "Done", data: `tk:d:${t.id}` }, { text: "Open Tasks", url: `${APP_URL}/tugas` }],
  ]);
}

export async function perintahTasks(ctx: Ctx, today: string): Promise<void> {
  if (!(await tugasSiap())) return void (await ctx.send(BELUM_SIAP));
  const terbuka = await listTugas({ selesai: false });
  if (terbuka.length === 0) return void (await ctx.send("No open tasks. Add one: /todo call the dentist"));
  const prioritas = (t: Tugas) => (t.priority === "high" ? 0 : 1);
  const kelompok = [
    { judul: "Overdue", isi: terbuka.filter((t) => t.date && t.date < today) },
    { judul: "Today", isi: terbuka.filter((t) => t.date === today) },
    { judul: "Upcoming", isi: terbuka.filter((t) => t.date && t.date > today) },
    { judul: "Someday", isi: terbuka.filter((t) => !t.date) },
  ].filter((k) => k.isi.length > 0);
  const lines: string[] = [`Open tasks (${terbuka.length})`];
  const tombol: Keyboard = [];
  for (const k of kelompok) {
    lines.push("", `${k.judul}:`);
    const tampil = [...k.isi].sort((a, b) => prioritas(a) - prioritas(b)).slice(0, 8);
    for (const t of tampil) {
      lines.push(baris(t, today));
      if ((k.judul === "Overdue" || k.judul === "Today") && tombol.length < 6) tombol.push([{ text: `Done: ${ringkas(t.title)}`, data: `tk:d:${t.id}` }]);
    }
    if (k.isi.length > tampil.length) lines.push(`…and ${k.isi.length - tampil.length} more`);
  }
  tombol.push([{ text: "Open Tasks", url: `${APP_URL}/tugas` }]);
  await ctx.send(lines.join("\n"), tombol);
}

/** `/done <kata>`: selesaikan tugas yang judulnya cocok (kalau tepat satu). */
export async function perintahDone(ctx: Ctx, kata: string): Promise<void> {
  if (!(await tugasSiap())) return void (await ctx.send(BELUM_SIAP));
  const q = kata.trim().toLowerCase();
  if (!q) return void (await ctx.send("Tell me which one, e.g. /done dentist. Or use /tasks and tap Done."));
  const cocok = (await listTugas({ selesai: false })).filter((t) => t.title.toLowerCase().includes(q));
  if (cocok.length === 0) return void (await ctx.send(`No open task matches "${kata.trim()}".`));
  if (cocok.length > 1) {
    return void (await ctx.send(`${cocok.length} tasks match, tap the one you finished:`, cocok.slice(0, 6).map((t) => [{ text: ringkas(t.title, 32), data: `tk:d:${t.id}` }])));
  }
  await selesaiTugas(cocok[0].id, true);
  await ctx.send(`Done: ${cocok[0].title}. Nice.`);
}

/** Tombol "tk:d:<id>" (selesai) dan "tk:s:<id>" (tunda ke besok). */
export async function callbackTugas(ctx: Ctx, today: string, data: string): Promise<boolean> {
  const m = data.match(/^tk:(d|s|u):(\d+)$/);
  if (!m) return false;
  const balas = async (teks: string) => (ctx.edit ? ctx.edit(teks) : ctx.send(teks));
  const id = Number(m[2]);
  const t = await ambilTugas(id);
  if (!t) {
    await balas("That task no longer exists.");
    return true;
  }
  if (m[1] === "d") {
    await selesaiTugas(id, true);
    await balas(`Done: ${t.title}. Nice.`);
  } else if (m[1] === "u") {
    await selesaiTugas(id, false);
    await balas(`Back on the list: ${t.title}.`);
  } else {
    const baru = await tundaTugas(id, today);
    await balas(`Moved "${t.title}" to ${baru ? tglPendek(baru) : "tomorrow"}.`);
  }
  return true;
}

/** Daftar tugas untuk pesan pagi: yang jatuh tempo hari ini dan yang terlewat. Kosong = tidak kirim apa-apa. */
export async function kirimTugasPagi(ctx: Ctx, today: string = todayWIB()): Promise<boolean> {
  if (!(await tugasSiap())) return false;
  const terbuka = await listTugas({ selesai: false });
  const terlewat = terbuka.filter((t) => t.date && t.date < today);
  const hariIni = terbuka.filter((t) => t.date === today);
  const tinggi = terbuka.filter((t) => !t.date && t.priority === "high");
  if (terlewat.length + hariIni.length + tinggi.length === 0) return false;

  const lines: string[] = ["Tasks"];
  const tombol: Keyboard = [];
  const tambah = (judul: string, isi: Tugas[]) => {
    if (isi.length === 0) return;
    lines.push("", `${judul}:`);
    for (const t of isi.slice(0, 8)) {
      lines.push(baris(t, today));
      if (tombol.length < 6) tombol.push([{ text: `Done: ${ringkas(t.title)}`, data: `tk:d:${t.id}` }]);
    }
    if (isi.length > 8) lines.push(`…and ${isi.length - 8} more`);
  };
  tambah("Today", hariIni);
  tambah("Overdue", terlewat);
  tambah("High priority, no date", tinggi);
  tombol.push([{ text: "Open Tasks", url: `${APP_URL}/tugas` }]);
  await ctx.send(lines.join("\n"), tombol);
  return true;
}
