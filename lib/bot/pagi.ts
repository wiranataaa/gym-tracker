import { statusTimbang } from "../body/db.ts";
import { tanggalFotoTerakhir } from "../foto/db.ts";
import { pengingatFoto } from "../foto/hitung.ts";
import { ambilKonsistensi } from "../konsistensi/db.ts";
import { barisTitik } from "../konsistensi/hitung.ts";
import { kutipanHariIni } from "../kutipan.ts";
import { addDays, fmtInt, fmtKg, isoWeekday, namaHari, tglLengkap, todayWIB } from "../time.ts";
import { dayTotals } from "../nutrition/db.ts";
import { awalMinggu } from "../report/hitung.ts";
import { belumDiminum } from "../suplemen/db.ts";
import type { Button } from "../telegram.ts";
import { getSettings } from "../workout/db.ts";
import { listSessions } from "../workout/history.ts";
import { handleBotInput, type Ctx } from "./handlers.ts";
import { hariKeRamadan } from "../ramadan/ramadan.ts";
import { pengingatTimbang } from "./pengingat.ts";
import { teksBagiRamadan } from "./ramadan.ts";
import { barisTidurPagi } from "./tidur.ts";
import { ambilKardioBebas } from "../kardio/db.ts";
import { teksKardio } from "../program/kardioDetail.ts";

export const APP_URL = process.env.APP_URL ?? "https://gym-tracker-nu-two-90.vercel.app";

/**
 * Pesan pagi, dikirim tiap hari (hari latihan atau bukan, pagi atau malam latihannya):
 * rekap singkat kemarin (latihan + kalori/protein), pengingat suplemen dan timbang,
 * lalu menu hari ini dengan target beban dan kardio. Semua angka dari kode, tanpa AI.
 */
export async function pesanPagi(ctx: Ctx): Promise<void> {
  const today = ctx.today ?? todayWIB();
  const kemarin = addDays(today, -1);

  const [sesi, nut, settings, st, suplemen, konsistensi, fotoTerakhir, kardioKemarin] = await Promise.all([
    listSessions(40),
    dayTotals(kemarin),
    getSettings(),
    statusTimbang(today),
    belumDiminum(today),
    ambilKonsistensi(today),
    tanggalFotoTerakhir(),
    ambilKardioBebas(kemarin),
  ]);
  const sKemarin = sesi.filter((s) => s.date === kemarin && s.status === "selesai" && s.totalSets > 0);

  const lines: string[] = [`☀️ Good morning, Nata! ${namaHari(today)}, ${tglLengkap(today)}`, "", `🔥 ${kutipanHariIni(today)}`, ""];

  if (sKemarin.length > 0) {
    const sets = sKemarin.reduce((a, s) => a + s.totalSets, 0);
    const vol = sKemarin.reduce((a, s) => a + s.volumeKg, 0);
    const energi = sKemarin.find((s) => s.energy)?.energy;
    lines.push(`🏋️ Yesterday: ${sKemarin.map((s) => s.dayName).join(" + ")} — ${sets} sets · ${fmtInt(vol)} kg${energi ? ` · energy ${energi}/5` : ""}`);
  } else if (konsistensi.tanggalIstirahat.includes(kemarin)) {
    lines.push("🏋️ Yesterday was your planned rest day.");
  } else if (settings.workout_days.includes(isoWeekday(kemarin))) {
    // Kalau sudah beberapa hari kosong, colekan di bawah yang bicara; kalau cuma kemarin, santai saja
    lines.push(konsistensi.pagi.level > 0 ? "🏋️ No training yesterday." : "🏋️ No training yesterday. That’s fine, pick up the same workout today.");
  } else {
    lines.push("🏋️ Yesterday was a rest day.");
  }
  if (kardioKemarin) lines.push(`🚶 Rest-day cardio yesterday: ${teksKardio(kardioKemarin.menit, kardioKemarin)}`);

  // Anti-bolos: titik minggu ini + colekan kalau sudah beberapa hari kerja kosong
  const { minggu } = konsistensi;
  lines.push(`📅 This week ${minggu.selesai}/${minggu.target} sessions (${minggu.skor}%): ${barisTitik(minggu.titik)}`);
  if (konsistensi.pagi.teks) lines.push(`💢 ${konsistensi.pagi.teks}`);

  if (nut.count > 0) {
    lines.push(`🍽️ Yesterday: ${fmtInt(nut.kcal)} / ${fmtInt(settings.target_kcal)} kcal · protein ${fmtKg(nut.proteinG)} / ${settings.target_protein_g} g`);
    if (nut.proteinG < settings.target_protein_g * 0.8) {
      lines.push("   Protein was under 80% of target yesterday. Add eggs, chicken breast, tempeh, or tofu to every meal today.");
    }
  } else {
    lines.push("🍽️ No meals logged yesterday. Send food photos here so calories and protein count.");
  }

  // Mode Ramadan: target maintenance dan pembagian sahur / berbuka / setelah tarawih
  if (settings.ramadan_aktif) {
    lines.push("", `🌙 Ramadan mode: maintenance target ${fmtInt(settings.target_kcal)} kcal · protein ${settings.target_protein_g} g.`, ...teksBagiRamadan(settings.target_kcal, settings.target_protein_g));
  } else {
    const hari = hariKeRamadan(today, settings.ramadan_start);
    if (hari != null && hari <= 7) lines.push("", `🌙 Ramadan starts in ${hari} days. Ramadan mode turns on automatically (maintenance calories, less training volume). Check the dates in the app → Settings.`);
  }

  // Tidur semalam: ingatkan catat (tombol ke app), atau ringkas kalau sudah dicatat
  const tidur = await barisTidurPagi(today);
  lines.push("", tidur.baris);

  // Suplemen yang minta diingatkan (creatine): tinggal tap "udah" kalau sudah diminum
  const tombolSuplemen: Button[] = [];
  if (suplemen.length > 0) {
    lines.push("", `💊 Today: ${suplemen.map((s) => `${s.name} — ${s.doseDesc}`).join(", ")}`);
    for (const s of suplemen) tombolSuplemen.push({ text: `✅ ${s.name.split(" ")[0]} taken`, data: `sp:${s.id}` });
  }

  // Pengingat timbang: di gym, hari latihan terakhir minggu itu (nggak ada timbangan di kosan)
  const mulai = awalMinggu(today);
  const timbang = pengingatTimbang({
    today,
    hariSejakTimbang: st.hariSejak,
    sudahTimbangMingguIni: st.sudahMingguIni,
    sesiSelesaiMingguIni: sesi.filter((s) => s.status === "selesai" && s.date >= mulai).length,
    targetSesi: settings.sessions_per_week,
  });
  lines.push(...timbang.baris);

  // Foto progres bulanan (Jumat kalau sudah >= 28 hari; kalau belum pernah foto, Senin/Rabu/Jumat)
  const foto = pengingatFoto(today, fotoTerakhir);
  if (foto) lines.push(...foto);

  const baris: Button[][] = [
    [
      { text: "📱 Open app", url: `${APP_URL}/gym` },
      ...(tidur.perluCatat ? [{ text: "😴 Log sleep", url: `${APP_URL}/gym` }] : []),
      ...(timbang.perlu ? [{ text: "⚖️ Log weigh-in", url: `${APP_URL}/badan` }] : []),
      ...(foto ? [{ text: "📸 Progress photo", url: `${APP_URL}/badan` }] : []),
    ],
  ];
  if (tidur.bangun) baris.push([tidur.bangun]);
  if (tombolSuplemen.length > 0) baris.push(tombolSuplemen);
  await ctx.send(lines.join("\n"), baris);

  // Menu hari ini (atau pesan istirahat kalau weekend), lengkap dengan target beban dan tombolnya
  await handleBotInput({ text: "/hari_ini" }, ctx);
}
