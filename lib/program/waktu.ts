// Rencana hari ini: gym pagi, gym malam, atau istirahat. Disimpan di daily_plans.plan ({ waktu_gym }).
// Istirahat yang dipilih sendiri juga menandai status "dilewati" (antrean nggak maju), tapi beda dengan
// "Skip": hari istirahat terjadwal nggak dihitung bolos. Murni kode, gampang dites.

export type WaktuGym = "pagi" | "malam";
export type PilihanHari = WaktuGym | "istirahat";

export const sahWaktuGym = (w: unknown): w is WaktuGym => w === "pagi" || w === "malam";
export const sahPilihan = (w: unknown): w is PilihanHari => sahWaktuGym(w) || w === "istirahat";

/** Jam gym yang dipilih (bentuk lama berupa array kosong, jadi aman kalau belum pernah dipilih). */
export function bacaWaktuGym(plan: unknown): WaktuGym | null {
  const w = (plan as { waktu_gym?: unknown } | null | undefined)?.waktu_gym;
  return sahWaktuGym(w) ? w : null;
}

/** Hari ini sengaja dijadikan hari istirahat? (pilihan "Rest day" dan belum dibatalkan) */
export function hariIstirahat(rencana: { status?: string; plan?: unknown } | null | undefined): boolean {
  return rencana?.status === "dilewati" && (rencana.plan as { waktu_gym?: unknown } | null | undefined)?.waktu_gym === "istirahat";
}

export const PESAN_WAKTU: Record<PilihanHari, string> = {
  pagi: "☀️ Got it, training this morning.",
  malam: "🌙 Got it, training tonight. I’ll remind you on Telegram around 19:00. Try to finish about 2 hours before bed so your sleep doesn’t suffer again.",
  istirahat: "😴 Rest day. No nagging today and it doesn’t count as skipping. The queue stays put, so the same workout waits for you next time. Recover properly: eat your protein and sleep.",
};
