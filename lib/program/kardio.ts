// Rekomendasi kardio (jalan di treadmill). Murni hitungan kode.
// Tujuannya kardio ringan (zona 2, masih bisa ngobrol) yang nggak ganggu pemulihan. Saat lean bulk
// jangan kebanyakan (kalori kebakar); saat recomp kardio ikut bantu membakar lemak.

import type { Fase } from "./fase.ts";

/** Saran kardio di hari istirahat (tanpa angkat beban). */
export const SARAN_KARDIO_ISTIRAHAT =
  "Rest-day cardio (optional): treadmill incline walk 30–45 min, 10–12% incline, 5–5.5 km/h, easy enough to talk. It burns fat without hurting recovery.";

export type Kardio = {
  menit: number;
  /** teks siap tampil */
  deskripsi: string;
  alasan: string;
};

export const KARDIO_DASAR_MENIT = 20;
export const KARDIO_MIN = 10;
export const KARDIO_MAKS = 45;
/** Hari latihan beban: Nata cuma punya ±1 jam, jadi kardio mentok di sini (hari recovery boleh lebih). */
export const KARDIO_MAKS_HARI_BEBAN = 20;

function ke5(n: number): number {
  return Math.round(n / 5) * 5;
}

export function rekomendasiKardio(args: {
  mode: "normal" | "singkat";
  /** hari recovery (Bonus F): kardio jadi menu utama */
  recovery?: boolean;
  /** laju berat kg/minggu dari rata-rata 7 hari; null = belum cukup data */
  lajuBeratKg: number | null;
  ramadan?: boolean;
  /** bawaan bulk */
  fase?: Fase;
}): Kardio {
  const { mode, recovery, lajuBeratKg, ramadan, fase = "bulk" } = args;
  let menit = recovery ? 35 : KARDIO_DASAR_MENIT;
  const alasan: string[] = [];

  if (mode === "singkat" && !recovery) {
    menit = 10;
    alasan.push("short version");
  } else if (ramadan) {
    menit = Math.min(menit, 15);
    alasan.push("Ramadan mode: reduced to save energy");
  } else if (lajuBeratKg != null && lajuBeratKg > 0.5) {
    menit += 10;
    alasan.push(
      recovery
        ? "gaining fast (>0.5 kg/week), more cardio"
        : "gaining fast (>0.5 kg/week): cardio capped at 20 min to fit the hour, add walking outside the gym",
    );
  } else if (fase === "bulk" && lajuBeratKg != null && lajuBeratKg < 0.2) {
    menit -= 5;
    alasan.push("gaining slowly (<0.2 kg/week), less cardio so you burn fewer calories");
  }

  menit = Math.min(recovery ? KARDIO_MAKS : KARDIO_MAKS_HARI_BEBAN, Math.max(KARDIO_MIN, ke5(menit)));
  return {
    menit,
    deskripsi: `Treadmill walk ${menit} min, 8–10% incline, 5–5.5 km/h (easy, you can still talk). Do it AFTER lifting.`,
    alasan: alasan.join("; "),
  };
}
