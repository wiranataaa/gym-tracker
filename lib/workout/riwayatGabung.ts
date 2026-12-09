// Daftar History: sesi angkat beban + kardio hari istirahat (tabel cardio_logs), digabung urut tanggal.
// Murni kode, gampang dites.

export type ItemRiwayat<S extends { id: number; date: string }, K extends { tanggal: string }> =
  | { jenis: "sesi"; tanggal: string; sesi: S }
  | { jenis: "kardio"; tanggal: string; kardio: K };

/**
 * Gabung dan urutkan dari yang terbaru. Di tanggal yang sama, kardio hari istirahat ditaruh
 * di bawah sesi (sesi biasanya yang lebih penting dilihat). Urutan sesi dalam satu tanggal dipertahankan.
 */
export function gabungRiwayat<S extends { id: number; date: string }, K extends { tanggal: string }>(sesi: S[], kardio: K[]): ItemRiwayat<S, K>[] {
  const semua: (ItemRiwayat<S, K> & { urut: number })[] = [
    ...sesi.map((s, i) => ({ jenis: "sesi" as const, tanggal: s.date, sesi: s, urut: i })),
    ...kardio.map((k, i) => ({ jenis: "kardio" as const, tanggal: k.tanggal, kardio: k, urut: sesi.length + i })),
  ];
  semua.sort((a, b) => {
    if (a.tanggal !== b.tanggal) return a.tanggal < b.tanggal ? 1 : -1;
    if (a.jenis !== b.jenis) return a.jenis === "sesi" ? -1 : 1;
    return a.urut - b.urut;
  });
  return semua.map(({ urut: _urut, ...item }) => item as ItemRiwayat<S, K>);
}
