// Konsistensi latihan: titik per hari minggu ini, skor, dan colekan anti-bolos.
// Murni kode (tanpa AI, tanpa database) supaya gampang dites. Semua angka dihitung di sini.

import type { WaktuGym } from "../program/waktu.ts";
import { awalMinggu, geser, skorKonsistensi } from "../report/hitung.ts";
import { isoWeekday, namaHari } from "../time.ts";

/** "sebelum" = hari sebelum sesi pertama yang pernah tercatat (belum mulai pakai app, bukan bolos).
 *  "istirahat" = hari latihan yang sengaja dijadikan hari istirahat (tombol Rest day), bukan bolos. */
export type StatusHari = "selesai" | "hari_ini" | "lewat" | "nanti" | "sebelum" | "istirahat";
export type TitikHari = { tanggal: string; label: string; status: StatusHari };

export type Minggu = {
  titik: TitikHari[];
  /** jumlah sesi selesai minggu ini (Senin-Minggu) */
  selesai: number;
  target: number;
  skor: number;
  /** hari latihan yang masih bisa dipakai: hari ini (kalau belum latihan) + hari kerja berikutnya */
  sisaHari: number;
  /** sesi yang masih dibutuhkan supaya jatah minggu ini terpenuhi */
  butuh: number;
  /** jatah minggu ini masih mungkin tercapai? */
  masihBisa: boolean;
};

type MasukanMinggu = {
  today: string;
  /** tanggal sesi selesai (boleh ada duplikat kalau sehari dua sesi) */
  tanggalSelesai: string[];
  /** hari latihan di pengaturan, 1 = Senin ... 7 = Minggu */
  hariLatihan: number[];
  target: number;
  /** tanggal yang dipilih sebagai hari istirahat */
  tanggalIstirahat?: string[];
};

/** Ringkasan minggu berjalan: satu titik per hari latihan (plus hari lain yang kebetulan dipakai latihan). */
export function ringkasMinggu(m: MasukanMinggu): Minggu {
  const mulai = awalMinggu(m.today);
  const selesaiSet = new Set(m.tanggalSelesai);
  const istirahat = new Set(m.tanggalIstirahat ?? []);
  const titik: TitikHari[] = [];
  // Sebelum sesi pertama yang pernah tercatat, hari yang lewat belum dihitung bolos
  const awalPakai = [...m.tanggalSelesai].sort()[0] ?? m.today;

  for (let i = 0; i < 7; i++) {
    const tanggal = geser(mulai, i);
    const hariKerja = m.hariLatihan.includes(isoWeekday(tanggal));
    if (!hariKerja && !selesaiSet.has(tanggal)) continue;
    const status: StatusHari = selesaiSet.has(tanggal)
      ? "selesai"
      : istirahat.has(tanggal)
        ? "istirahat"
        : tanggal === m.today
        ? "hari_ini"
        : tanggal < awalPakai
          ? "sebelum"
          : tanggal < m.today
            ? "lewat"
            : "nanti";
    titik.push({ tanggal, label: namaHari(tanggal).slice(0, 3), status });
  }

  const selesai = m.tanggalSelesai.filter((t) => t >= mulai && t <= geser(mulai, 6)).length;
  const sisaHari = titik.filter((t) => t.status === "hari_ini" || t.status === "nanti").length;
  const butuh = Math.max(0, m.target - selesai);
  return { titik, selesai, target: m.target, skor: skorKonsistensi(selesai, m.target), sisaHari, butuh, masihBisa: butuh <= sisaHari };
}

export type Colekan = {
  /** 0 = nggak perlu; 1 = lembut; 2 = tegas; 3 = lama libur (beban otomatis dikurangi) */
  level: 0 | 1 | 2 | 3;
  teks: string | null;
  /** hari kerja berturut-turut yang kosong sampai kemarin */
  hariKerjaKosong: number;
  /** hari sejak sesi terakhir; null = belum pernah latihan */
  hariSejak: number | null;
};

const TIDAK: Colekan = { level: 0, teks: null, hariKerjaKosong: 0, hariSejak: null };

function selisihHari(a: string, b: string): number {
  return Math.round((Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10)) - Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10))) / 86_400_000);
}

/**
 * Colekan anti-bolos untuk pagi hari. Hanya di hari latihan dan kalau hari ini belum latihan.
 * Dihitung dari hari KERJA yang kosong berturut-turut (weekend nggak dihitung, jadi Senin habis
 * Jumat latihan nggak dicolek). `abaikanHariIni` = hari ini sudah latihan, lagi latihan, atau sengaja di-skip.
 */
export function colekanPagi(m: { today: string; tanggalSelesai: string[]; hariLatihan: number[]; abaikanHariIni: boolean; tanggalIstirahat?: string[] }): Colekan {
  if (m.abaikanHariIni || !m.hariLatihan.includes(isoWeekday(m.today))) return TIDAK;
  const selesaiSet = new Set(m.tanggalSelesai);
  if (selesaiSet.has(m.today)) return TIDAK;

  const sebelum = m.tanggalSelesai.filter((t) => t < m.today).sort();
  const terakhir = sebelum[sebelum.length - 1] ?? null;
  if (!terakhir) {
    return { level: 1, hariKerjaKosong: 0, hariSejak: null, teks: "Not a single session logged. The first one is the hardest and matters most. Start today; even the 30-minute version counts." };
  }

  const hariSejak = selisihHari(m.today, terakhir);
  let kosong = 0;
  for (let d = geser(m.today, -1); d > terakhir; d = geser(d, -1)) {
    // Hari istirahat yang dipilih sendiri bukan hari kosong
    if (m.hariLatihan.includes(isoWeekday(d)) && !(m.tanggalIstirahat ?? []).includes(d)) kosong++;
  }

  if (hariSejak >= 7) {
    const pangkas = hariSejak >= 14 ? "about 80%" : "about 90%";
    return {
      level: 3,
      hariKerjaKosong: kosong,
      hariSejak,
      teks: `${hariSejak} days without the gym. Weights are automatically cut to ${pangkas} of last time, so there’s nothing to fear. The only heavy part is walking through the door. Do it today; use the 30-minute version if you’re tired.`,
    };
  }
  if (kosong >= 3) {
    return {
      level: 2,
      hariKerjaKosong: kosong,
      hariSejak,
      teks: `${kosong} weekdays in a row with nothing (last gym ${hariSejak} days ago). The longer you wait, the harder it gets. Just 3 compound lifts today: tap "Tired? Short version" if you’re low.`,
    };
  }
  if (kosong === 2) {
    return {
      level: 1,
      hariKerjaKosong: kosong,
      hariSejak,
      teks: "2 weekdays without the gym. This is where on-off starts. Just show up today; even 30 minutes counts.",
    };
  }
  return { ...TIDAK, hariKerjaKosong: kosong, hariSejak };
}

/**
 * Colekan sore/malam: dikirim kalau hari ini hari latihan, belum ada sesi, dan jatah minggu ini belum penuh.
 * Kalau Nata sendiri menjadwalkan gym MALAM, pengingatnya dikirim walau jatah sudah penuh atau bukan hari latihan.
 * Mengembalikan null kalau nggak perlu dicolek.
 */
export function colekanMalam(m: { today: string; minggu: Minggu; hariLatihan: number[]; abaikanHariIni: boolean; waktuGym?: WaktuGym | null }): string | null {
  if (m.abaikanHariIni) return null;
  if (m.minggu.titik.some((t) => t.tanggal === m.today && t.status === "selesai")) return null;
  const { selesai, target, butuh, sisaHari, masihBisa } = m.minggu;

  if (m.waktuGym === "malam") {
    const penentu = butuh > 0 && sisaHari === 1 ? " This is your last chance this week." : "";
    return `🌙 Gym time, like you planned: tonight. This week ${selesai}/${target} sessions.${penentu} Go. Tired? The 30-minute version counts.`;
  }

  if (!m.hariLatihan.includes(isoWeekday(m.today)) || butuh <= 0) return null;

  const status = `${m.waktuGym === "pagi" ? "You planned the morning and it didn’t happen. " : ""}Only ${selesai}/${target} sessions this week.`;
  if (!masihBisa) {
    return `No session logged today. ${status} The weekly quota is out of reach, but sessions still count. Don’t let the week end at zero: 30 minutes beats nothing.`;
  }
  if (sisaHari === 1) {
    return `No session logged today and this is your last chance this week. ${status} ${butuh} to go. If you’re going tonight, go. Tired? Do the 30-minute version.`;
  }
  return `No session logged today. ${status} ${butuh} to go, ${sisaHari} training days left (including today). If you’re going tonight, go. Tired? Do the 30-minute version.`;
}

const IKON: Record<StatusHari, string> = { selesai: "✅", hari_ini: "👉", lewat: "❌", nanti: "▫️", sebelum: "▫️", istirahat: "😴" };

/** Satu baris untuk bot: "Sen ✅ · Sel ❌ · Rab 👉 · Kam ▫️ · Jum ▫️". */
export function barisTitik(titik: TitikHari[]): string {
  return titik.map((t) => `${t.label} ${IKON[t.status]}`).join(" · ");
}
