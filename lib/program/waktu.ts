// Rencana jam gym hari ini: pagi atau malam. Disimpan di daily_plans.plan ({ waktu_gym }).
// Murni kode, gampang dites.

export type WaktuGym = "pagi" | "malam";

export const sahWaktuGym = (w: unknown): w is WaktuGym => w === "pagi" || w === "malam";

/** Baca dari kolom plan (bentuk lama berupa array kosong, jadi aman kalau belum pernah dipilih). */
export function bacaWaktuGym(plan: unknown): WaktuGym | null {
  const w = (plan as { waktu_gym?: unknown } | null | undefined)?.waktu_gym;
  return sahWaktuGym(w) ? w : null;
}

export const PESAN_WAKTU: Record<WaktuGym, string> = {
  pagi: "☀️ Got it, training this morning.",
  malam: "🌙 Got it, training tonight. I’ll remind you on Telegram around 19:00. Try to finish about 2 hours before bed so your sleep doesn’t suffer again.",
};
