// Pengaturan kunci yang disimpan per HP (localStorage), bukan di database:
// berapa detik app boleh ditinggal (layar HP dikunci / pindah app) sebelum ikut terkunci.
export const KUNCI_JEDA_KELUAR = "dt_kunci_keluar";
export const JEDA_KELUAR_BAWAAN = 30; // detik
/** -1 = mati (hanya timer idle). */
export const PILIHAN_JEDA_KELUAR = [
  { detik: 0, label: "Right away" },
  { detik: 30, label: "After 30 seconds" },
  { detik: 120, label: "After 2 minutes" },
  { detik: -1, label: "Don’t lock when I leave" },
] as const;

export function bacaJedaKeluar(): number {
  try {
    const v = Number(window.localStorage.getItem(KUNCI_JEDA_KELUAR));
    const mentah = window.localStorage.getItem(KUNCI_JEDA_KELUAR);
    if (mentah === null || !Number.isFinite(v)) return JEDA_KELUAR_BAWAAN;
    return PILIHAN_JEDA_KELUAR.some((p) => p.detik === v) ? v : JEDA_KELUAR_BAWAAN;
  } catch {
    return JEDA_KELUAR_BAWAAN;
  }
}
