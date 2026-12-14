// Pisahkan satu struk campur (mis. sabun + camilan) jadi beberapa pengeluaran per pos.
// Murni kode: AI cuma MEMBACA nama barang dan harga yang tercetak; pembagian pajak/service/diskon dihitung di sini.

export type ItemStruk = { nama: string; harga: number; kategoriId: number | null };

export type GrupSplit = {
  kategoriId: number | null;
  item: string[];
  /** jumlah harga barang di pos ini, persis seperti tercetak */
  subtotal: number;
  /** bagian dari TOTAL yang dibayar (sudah termasuk porsi pajak/service/diskon) */
  jumlah: number;
};

export type HasilSplit = {
  grup: GrupSplit[];
  /** total dibayar dikurangi jumlah harga barang (pajak, service, ongkir, pembulatan; negatif kalau ada diskon) */
  selisih: number;
  /** false kalau selisihnya terlalu besar untuk sekadar pajak (ada barang yang tidak terbaca?) */
  wajar: boolean;
};

export const MAKS_GRUP = 6;

/**
 * Total dibagi ke pos-pos sebanding dengan harga barangnya. Itu sama dengan "pajak dan diskon dibagi
 * rata sesuai porsi", dan jumlah semua bagian SELALU persis sama dengan total yang dibayar.
 */
export function alokasiStruk(items: ItemStruk[], total: number): HasilSplit {
  const peta = new Map<number | null, GrupSplit>();
  for (const it of items) {
    if (!Number.isFinite(it.harga) || it.harga <= 0) continue;
    const g = peta.get(it.kategoriId) ?? { kategoriId: it.kategoriId, item: [], subtotal: 0, jumlah: 0 };
    g.item.push(it.nama);
    g.subtotal += it.harga;
    peta.set(it.kategoriId, g);
  }
  const grup = [...peta.values()].sort((a, b) => b.subtotal - a.subtotal);
  const S = grup.reduce((a, g) => a + g.subtotal, 0);
  if (S <= 0 || total <= 0) return { grup: [{ kategoriId: null, item: [], subtotal: 0, jumlah: Math.max(0, total) }], selisih: total, wajar: false };

  // Terlalu banyak pos: yang terkecil digabung ke yang terbesar
  while (grup.length > MAKS_GRUP) {
    const kecil = grup.pop()!;
    grup[0].item.push(...kecil.item);
    grup[0].subtotal += kecil.subtotal;
  }

  // Bagi total dengan metode sisa terbesar supaya jumlahnya persis
  const tepat = grup.map((g) => (total * g.subtotal) / S);
  grup.forEach((g, i) => (g.jumlah = Math.floor(tepat[i])));
  let sisa = total - grup.reduce((a, g) => a + g.jumlah, 0);
  const urut = tepat.map((t, i) => ({ i, f: t - Math.floor(t) })).sort((a, b) => b.f - a.f);
  for (let k = 0; sisa > 0; k = (k + 1) % urut.length, sisa--) grup[urut[k].i].jumlah += 1;

  const selisih = total - S;
  return { grup: [...grup].sort((a, b) => b.jumlah - a.jumlah), selisih, wajar: Math.abs(selisih) <= total * 0.35 };
}

/** Catatan untuk satu bagian: "FamilyMart: sabun, detergen" (maks 120 huruf). */
export function catatanGrup(toko: string, g: GrupSplit): string {
  const isi = g.item.join(", ");
  return (toko ? `${toko}: ${isi}` : isi).slice(0, 120);
}
