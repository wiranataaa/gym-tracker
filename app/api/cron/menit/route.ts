import { timingSafeEqual } from "node:crypto";
import { baca, catatTerkirim, listReminders, logTerkirim } from "@/lib/catatan/db.ts";
import { KODE_PING_JAM, kejadianBerikut, menitTelat, waktuPingTiba } from "@/lib/catatan/waktu.ts";
import { catatPingTugas, tugasUntukPing } from "@/lib/tugas/db.ts";
import { sendMessage } from "@/lib/telegram.ts";
import { jamWIB, todayWIB } from "@/lib/time.ts";

// Dipanggil GitHub Actions tiap ±5 menit (.github/workflows/pengingat.yml), bukan Vercel Cron,
// karena paket gratis Vercel hanya boleh cron harian. Tugasnya: kirim ping tepat jam untuk
// pengingat dan tugas yang punya jam. Murah: dua pembacaan database kalau tidak ada yang jatuh tempo.
export const maxDuration = 30;

function sama(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const telatTeks = (jam: string, sekarang: string) => {
  const m = menitTelat(jam, sekarang);
  return m >= 20 ? ` (set for ${jam})` : "";
};

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  const auth = request.headers.get("authorization") ?? "";
  if (!secret || !sama(auth, `Bearer ${secret}`)) return new Response("Unauthorized", { status: 401 });

  const chatId = Number(process.env.TELEGRAM_CHAT_ID);
  if (!Number.isFinite(chatId)) return Response.json({ ok: false, error: "TELEGRAM_CHAT_ID kosong" }, { status: 500 });

  const now = new Date();
  const today = todayWIB(now);
  const sekarang = jamWIB(now);
  let terkirim = 0;

  // Pengingat (tabel reminders): kejadian hari ini yang punya jam
  const reminders = (await listReminders({ selesai: false })).filter((r) => r.time);
  const log = await logTerkirim(reminders.map((r) => r.id));
  for (const r of reminders) {
    const occ = kejadianBerikut(r.date, r.repeat, today);
    if (occ !== today || !waktuPingTiba(occ, r.time, today, sekarang)) continue;
    if (log.has(`${r.id}|${today}|${KODE_PING_JAM}`)) continue;
    await sendMessage(chatId, `Reminder now: ${r.title}${telatTeks(r.time!, sekarang)}${r.note ? `\n${r.note}` : ""}`, r.repeat === "none" ? [[{ text: "Done", data: `rm:d:${r.id}` }, { text: "+1 day", data: `rm:s:${r.id}:1` }]] : undefined);
    await catatTerkirim(r.id, today, KODE_PING_JAM);
    terkirim++;
  }

  // Tugas yang punya jam
  for (const t of await tugasUntukPing(today, sekarang)) {
    await sendMessage(chatId, `Task due now: ${t.title}${telatTeks(t.time!, sekarang)}`, [[{ text: "Done", data: `tk:d:${t.id}` }, { text: "Tomorrow", data: `tk:s:${t.id}` }]]);
    await catatPingTugas(t.id, t.date!, t.time!);
    terkirim++;
  }

  return Response.json({ ok: true, today, sekarang, terkirim });
}
