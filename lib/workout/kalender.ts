// Kalender latihan di halaman Progress: susunan hari satu bulan + tanda latihan. Murni kode, gampang dites.

export type HariKalender = {
  tanggal: string;
  angka: number;
  /** sesi latihan selesai di hari itu (yang pertama), null kalau tidak latihan */
  sesiId: number | null;
  /** kardio hari istirahat (tanpa latihan beban) */
  kardio: boolean;
  hariIni: boolean;
  depan: boolean;
};

export type Kalender = {
  bulan: string;
  label: string;
  /** kolom Senin..Minggu; null = kotak kosong sebelum tanggal 1 */
  kotak: (HariKalender | null)[];
  hariLatihan: number;
  hariKardio: number;
};

const NAMA_BULAN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const bulanValid = (v: unknown): v is string => typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);

export function jumlahHari(bulan: string): number {
  return new Date(Date.UTC(+bulan.slice(0, 4), +bulan.slice(5, 7), 0)).getUTCDate();
}

export function susunKalender(bulan: string, data: { sesi: { id: number; date: string }[]; kardio: string[]; today: string }): Kalender {
  const tahun = +bulan.slice(0, 4);
  const ke = +bulan.slice(5, 7) - 1;
  const awal = new Date(Date.UTC(tahun, ke, 1)).getUTCDay(); // 0 = Minggu
  const kosong = (awal + 6) % 7;
  const sesiPer = new Map<string, number>();
  for (const s of data.sesi) if (!sesiPer.has(s.date)) sesiPer.set(s.date, s.id);
  const kardio = new Set(data.kardio);

  const kotak: (HariKalender | null)[] = Array.from({ length: kosong }, () => null);
  let hariLatihan = 0;
  let hariKardio = 0;
  for (let d = 1; d <= jumlahHari(bulan); d++) {
    const tanggal = `${bulan}-${String(d).padStart(2, "0")}`;
    const sesiId = sesiPer.get(tanggal) ?? null;
    const kardioSaja = sesiId === null && kardio.has(tanggal);
    if (sesiId !== null) hariLatihan++;
    if (kardioSaja) hariKardio++;
    kotak.push({ tanggal, angka: d, sesiId, kardio: kardioSaja, hariIni: tanggal === data.today, depan: tanggal > data.today });
  }
  return { bulan, label: `${NAMA_BULAN[ke]} ${tahun}`, kotak, hariLatihan, hariKardio };
}
