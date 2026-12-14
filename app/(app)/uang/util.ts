const NAMA_BULAN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const labelBulan = (b: string) => `${NAMA_BULAN[+b.slice(5, 7) - 1]} ${b.slice(0, 4)}`;

/** ?m=YYYY-MM dari alamat; di luar bentuk atau melewati `maks` = bulan ini. */
export function pilihBulan(m: string | undefined, bulanIni: string, maks: string = bulanIni): string {
  return m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) && m <= maks ? m : bulanIni;
}
