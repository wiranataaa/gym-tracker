import { catatanSiap, infoKejadian, listReminders, statistikCatatan } from "../catatan/db.ts";
import { kapanTeks } from "../catatan/waktu.ts";
import { keuanganSiap, listKategori, listTxRentang } from "../finance/db.ts";
import { fmtRp } from "../finance/uang.ts";
import { awalMinggu } from "../report/hitung.ts";
import { statistikTugas } from "../tugas/db.ts";
import { addDays, tglPendek, todayWIB } from "../time.ts";
import { getSettings } from "../workout/db.ts";
import { listSessions } from "../workout/history.ts";
import type { Ctx } from "./handlers.ts";
import { APP_URL } from "./pagi.ts";

// Review mingguan lintas bagian (Gym, Money, Notes, Tasks). Semua angka dihitung kode, tanpa AI.
// Tiap bagian dibungkus sendiri: kalau satu gagal dibaca, bagian lain tetap terkirim.

async function bagianGym(mulai: string, akhir: string): Promise<string | null> {
  const [sesi, settings] = await Promise.all([listSessions(300), getSettings()]);
  const minggu = sesi.filter((s) => s.status === "selesai" && s.totalSets > 0 && s.date >= mulai && s.date <= akhir);
  const lalu = sesi.filter((s) => s.status === "selesai" && s.totalSets > 0 && s.date >= addDays(mulai, -7) && s.date < mulai);
  const cardio = sesi.filter((s) => s.date >= mulai && s.date <= akhir).reduce((a, s) => a + (s.cardioMin ?? 0), 0);
  const banding = lalu.length ? ` (last week ${lalu.length})` : "";
  return `Gym: ${minggu.length} of ${settings.sessions_per_week} sessions${banding}${cardio > 0 ? `, ${cardio} min cardio` : ""}.`;
}

async function bagianUang(mulai: string, akhir: string): Promise<string | null> {
  if (!(await keuanganSiap())) return null;
  const [ini, lalu, kategori] = await Promise.all([listTxRentang(mulai, akhir), listTxRentang(addDays(mulai, -7), addDays(mulai, -1)), listKategori(true)]);
  const belanja = (l: typeof ini) => l.filter((t) => t.jenis === "expense");
  const total = belanja(ini).reduce((a, t) => a + t.jumlah, 0);
  const totalLalu = belanja(lalu).reduce((a, t) => a + t.jumlah, 0);
  if (total === 0 && totalLalu === 0) return null;
  const perKat = new Map<number | null, number>();
  for (const t of belanja(ini)) perKat.set(t.kategoriId, (perKat.get(t.kategoriId) ?? 0) + t.jumlah);
  const atas = [...perKat].sort((a, b) => b[1] - a[1])[0];
  const namaAtas = atas ? (kategori.find((k) => k.id === atas[0])?.name ?? "Uncategorized") : null;
  const selisih = total - totalLalu;
  const banding = totalLalu > 0 ? ` (${selisih >= 0 ? "up" : "down"} ${fmtRp(Math.abs(selisih))} vs last week)` : "";
  return `Money: spent ${fmtRp(total)}${banding}${namaAtas ? `. Biggest: ${namaAtas}, ${fmtRp(atas[1])}` : ""}.`;
}

async function bagianCatatan(mulai: string, akhir: string, today: string): Promise<string[]> {
  if (!(await catatanSiap())) return [];
  const [s, reminders] = await Promise.all([statistikCatatan(mulai, akhir), listReminders({ selesai: false })]);
  const hari = Math.round((Date.UTC(+akhir.slice(0, 4), +akhir.slice(5, 7) - 1, +akhir.slice(8, 10)) - Date.UTC(+mulai.slice(0, 4), +mulai.slice(5, 7) - 1, +mulai.slice(8, 10))) / 86_400_000) + 1;
  const baris = [`Notes: ${s.catatanBaru} new ${s.catatanBaru === 1 ? "note" : "notes"}. Journal: ${s.hariJurnal} of ${hari} days${s.rataMood != null ? `, average mood ${s.rataMood}/5` : ""}.`];
  const depan = reminders
    .map((r) => ({ r, info: infoKejadian(r, today) }))
    .filter((x) => x.info.hariLagi >= 0 && x.info.hariLagi <= 7)
    .sort((a, b) => (a.info.tanggal < b.info.tanggal ? -1 : 1));
  if (depan.length) baris.push(`Coming up: ${depan.slice(0, 4).map((x) => `${x.r.title} (${kapanTeks(x.info.tanggal, today) || tglPendek(x.info.tanggal)})`).join("; ")}.`);
  return baris;
}

async function bagianTugas(mulai: string, akhir: string, today: string): Promise<string | null> {
  const s = await statistikTugas(mulai, akhir, today);
  if (s.selesai + s.dibuat + s.terbuka === 0) return null;
  return `Tasks: ${s.selesai} done, ${s.dibuat} added. Still open: ${s.terbuka}${s.terlewat ? ` (${s.terlewat} overdue)` : ""}.`;
}

/** Susun teks review untuk minggu yang memuat `today` (Senin sampai hari ini). */
export async function susunReview(today: string): Promise<string> {
  const mulai = awalMinggu(today);
  const bagian: string[] = [];
  const coba = async (fn: () => Promise<string | string[] | null>) => {
    try {
      const r = await fn();
      if (Array.isArray(r)) bagian.push(...r);
      else if (r) bagian.push(r);
    } catch (e) {
      console.error("Bagian review gagal:", e);
    }
  };
  await coba(() => bagianGym(mulai, today));
  await coba(() => bagianUang(mulai, today));
  await coba(() => bagianCatatan(mulai, today, today));
  await coba(() => bagianTugas(mulai, today, today));
  return [`Weekly review (${tglPendek(mulai)} to ${tglPendek(today)})`, "", ...bagian.map((b) => `• ${b}`), "", "Pick one thing to carry into next week, and add it as a task: /todo ..."].join("\n");
}

export async function perintahReview(ctx: Ctx): Promise<void> {
  const today = ctx.today ?? todayWIB();
  await ctx.send(await susunReview(today), [[{ text: "Open Tasks", url: `${APP_URL}/tugas` }, { text: "Open Notes", url: `${APP_URL}/catatan` }]]);
}

/** Dikirim tiap Minggu malam dari cron. */
export async function kirimReviewMingguan(ctx: Ctx): Promise<boolean> {
  await perintahReview(ctx);
  return true;
}
