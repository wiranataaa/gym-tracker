// Apakah kesimpulan yang tersimpan masih cocok dengan catatan sekarang? (misalnya makan malam dan whey
// baru dicatat setelah kesimpulannya dibuat). Murni kode, gampang dites.

export type Tercatat = {
  kcal: number;
  proteinG: number;
  makan: number;
  /** dosis suplemen yang tercatat; null kalau kesimpulan lama belum menyimpannya */
  suplemen: { nama: string; diminum: number }[] | null;
};

const angka = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null);

/** Angka yang dipakai kesimpulan tersimpan (kolom raw_numbers). null kalau bentuknya nggak dikenal. */
export function bacaDipakai(raw: unknown): Tercatat | null {
  const r = raw as { nutrisi_hari_ini?: Record<string, unknown>; suplemen?: unknown } | null | undefined;
  const n = r?.nutrisi_hari_ini;
  const kcal = angka(n?.kcal);
  const proteinG = angka(n?.protein_g);
  const makan = angka(n?.jumlah_makan_tercatat);
  if (kcal == null || proteinG == null || makan == null) return null;
  const suplemen = Array.isArray(r?.suplemen)
    ? (r.suplemen as { nama?: unknown; diminum?: unknown }[])
        .filter((s) => typeof s?.nama === "string" && angka(s?.diminum) != null)
        .map((s) => ({ nama: s.nama as string, diminum: s.diminum as number }))
    : null;
  return { kcal, proteinG, makan, suplemen };
}

/**
 * Kesimpulan disimpan satu per tanggal. Cek apakah isinya memang tentang sesi ini (bisa beda kalau sehari
 * dua sesi, atau sesi lama dihapus lalu diulang) dan apakah jumlah set-nya masih sama.
 */
export function sesiBasi(raw: unknown, sessionId: number, jumlahSet: number): string | null {
  const r = raw as { session_id?: unknown; total_set_kerja?: unknown } | null | undefined;
  const id = angka(r?.session_id);
  if (id != null && id !== sessionId) return "This summary was written for another workout on the same day. Updating replaces it with one for this workout.";
  const set = angka(r?.total_set_kerja);
  if (set != null && set !== jumlahSet) return `Your sets changed since this summary (${set} → ${jumlahSet}). Update it to include them.`;
  return null;
}

const fmt = (n: number) =>Math.round(n).toLocaleString("en-US");

/** Teks kalau catatan sudah berubah sejak kesimpulan dibuat; null kalau masih sama. */
export function catatanBasi(dipakai: Tercatat | null, sekarang: Tercatat): string | null {
  if (!dipakai) return null;
  const a = { kcal: Math.round(dipakai.kcal), p: Math.round(dipakai.proteinG) };
  const b = { kcal: Math.round(sekarang.kcal), p: Math.round(sekarang.proteinG) };
  if (a.kcal !== b.kcal || a.p !== b.p || dipakai.makan !== sekarang.makan) {
    return `Your log changed since this summary: ${fmt(a.kcal)} → ${fmt(b.kcal)} kcal, protein ${a.p} → ${b.p} g. Update it to include everything.`;
  }
  if (dipakai.suplemen && sekarang.suplemen) {
    const lama = new Map(dipakai.suplemen.map((s) => [s.nama, s.diminum]));
    const beda = sekarang.suplemen.filter((s) => (lama.get(s.nama) ?? 0) !== s.diminum);
    if (beda.length > 0) return `Supplements changed since this summary (${beda.map((s) => s.nama).join(", ")}). Update it to include them.`;
  }
  return null;
}
