import { isoWeekday } from "../time.ts";

const PANDUAN =
  "Weigh at the gym BEFORE training, light clothes, no shoes, and keep the same conditions every week (so the numbers compare).";

export type MasukanPengingat = {
  today: string;
  /** hari sejak timbangan terakhir; null = belum pernah */
  hariSejakTimbang: number | null;
  /** sudah ada timbangan di minggu ini (Senin-Minggu)? */
  sudahTimbangMingguIni: boolean;
  sesiSelesaiMingguIni: number;
  targetSesi: number;
};

/**
 * Pengingat timbang di pesan pagi. Nata nggak punya timbangan di kosan, jadi timbang di gym pada
 * hari latihan TERAKHIR tiap minggu (Senin-Jumat). Karena hari terakhirnya belum tentu Jumat:
 *  - Jumat: pengingat tegas kalau minggu ini belum timbang.
 *  - Kamis: pengingat lembut ("kalau ini sesi terakhir minggu ini ...").
 *  - Senin-Rabu: hanya kalau jatah sesi minggu itu sudah terpenuhi (berarti bisa jadi udah sesi terakhir).
 *  - Weekend: nggak ada pengingat (nggak ada timbangan).
 * Murni fungsi, gampang dites.
 */
export function pengingatTimbang(m: MasukanPengingat): { baris: string[]; perlu: boolean } {
  const hari = isoWeekday(m.today);
  const kosong = { baris: [] as string[], perlu: false };

  if (hari >= 6 || m.sudahTimbangMingguIni) return kosong;

  if (hari === 5) {
    return {
      perlu: true,
      baris: ["", `⚖️ It’s the last day of the week and you haven’t weighed in. ${PANDUAN}`, "Log it with the button below, or send /weigh 71.4 gym. The weekly report comes Sunday evening."],
    };
  }
  if (hari === 4) {
    return {
      perlu: true,
      baris: ["", `⚖️ If today is your last session this week, weigh in too. ${PANDUAN}`, "Log it with the button below, or send /weigh 71.4 gym."],
    };
  }
  if (m.sesiSelesaiMingguIni >= m.targetSesi) {
    return {
      perlu: true,
      baris: ["", `⚖️ You’ve done ${m.sesiSelesaiMingguIni} sessions this week. If today’s the last one, weigh in too. ${PANDUAN}`],
    };
  }
  if (m.hariSejakTimbang == null) {
    return { perlu: true, baris: ["", `⚖️ You’ve never weighed in on this app. Start this week. ${PANDUAN}`] };
  }
  return kosong;
}
