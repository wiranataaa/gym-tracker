// Pemeriksaan hasil baca layar Tanita. Murni kode: AI cuma membaca angka, kodelah yang menilai
// apakah angkanya masuk akal.

export type KomposisiBaca = {
  tanggal: string | null; // "YYYY-MM-DD"
  jam: string | null; // "HH:MM"
  beratKg: number | null;
  bodyFatPct: number | null;
  muscleMassKg: number | null;
  muscleScore: number | null;
  bmi: number | null;
  muscleQuality: number | null;
  visceralFat: number | null;
  boneMassKg: number | null;
  bodyWaterPct: number | null;
  bmrKcal: number | null;
  metabolicAge: number | null;
};

export type HasilValidasi = {
  /** masalah serius: angka hampir pasti salah baca, jangan disimpan tanpa dikoreksi */
  masalah: string[];
  /** peringatan: kemungkinan benar tapi layak dicek */
  peringatan: string[];
};

const RENTANG: { kunci: keyof KomposisiBaca; nama: string; min: number; maks: number; satuan: string }[] = [
  { kunci: "beratKg", nama: "Weight", min: 30, maks: 250, satuan: "kg" },
  { kunci: "bodyFatPct", nama: "Body fat", min: 3, maks: 60, satuan: "%" },
  { kunci: "muscleMassKg", nama: "Muscle mass", min: 15, maks: 120, satuan: "kg" },
  { kunci: "bmi", nama: "BMI", min: 12, maks: 55, satuan: "" },
  { kunci: "visceralFat", nama: "Visceral fat", min: 1, maks: 30, satuan: "" },
  { kunci: "boneMassKg", nama: "Bone mass", min: 1, maks: 6, satuan: "kg" },
  { kunci: "bodyWaterPct", nama: "Body water", min: 30, maks: 75, satuan: "%" },
  { kunci: "bmrKcal", nama: "BMR", min: 900, maks: 3500, satuan: "kcal" },
  { kunci: "metabolicAge", nama: "Metabolic age", min: 10, maks: 90, satuan: "" },
];

/**
 * Lemak dari massa: berat = lemak + otot + tulang (begitu cara Tanita membaginya). Dipakai buat memeriksa
 * dan melengkapi hasil baca. null kalau angkanya tidak lengkap atau tidak masuk akal.
 */
export function lemakDariMassa(d: Pick<KomposisiBaca, "beratKg" | "muscleMassKg" | "boneMassKg">): number | null {
  if (d.beratKg == null || d.muscleMassKg == null || d.boneMassKg == null || d.beratKg <= 0) return null;
  const pct = ((d.beratKg - d.muscleMassKg - d.boneMassKg) / d.beratKg) * 100;
  return pct >= 3 && pct <= 60 ? Math.round(pct * 10) / 10 : null;
}

/** Isi angka yang tidak terbaca tapi bisa dihitung pasti dari angka lain (BMI, body fat). */
export function lengkapiKomposisi(d: KomposisiBaca, tinggiCm: number): { data: KomposisiBaca; dihitung: string[] } {
  const data = { ...d };
  const dihitung: string[] = [];
  if (data.bmi == null && data.beratKg != null && tinggiCm > 0) {
    data.bmi = Math.round((data.beratKg / (tinggiCm / 100) ** 2) * 10) / 10;
    dihitung.push("BMI");
  }
  if (data.bodyFatPct == null) {
    const lemak = lemakDariMassa(data);
    if (lemak != null) {
      data.bodyFatPct = lemak;
      dihitung.push("Body fat");
    }
  }
  return { data, dihitung };
}

export function validasiKomposisi(d: KomposisiBaca, tinggiCm: number): HasilValidasi {
  const masalah: string[] = [];
  const peringatan: string[] = [];

  if (d.beratKg == null) masalah.push("Couldn’t read the weight.");

  for (const r of RENTANG) {
    const v = d[r.kunci];
    if (typeof v === "number" && (v < r.min || v > r.maks)) {
      masalah.push(`${r.nama} ${v}${r.satuan ? " " + r.satuan : ""} is outside the normal range (${r.min}-${r.maks}).`);
    }
  }

  // BMI harus cocok dengan berat dan tinggi (pembaca sering tertukar kolom)
  if (d.beratKg != null && d.bmi != null && tinggiCm > 0) {
    const hitung = d.beratKg / (tinggiCm / 100) ** 2;
    if (Math.abs(hitung - d.bmi) > 1.2) {
      masalah.push(`BMI ${d.bmi} doesn’t match weight ${d.beratKg} kg and height ${tinggiCm} cm (should be about ${hitung.toFixed(1)}). Some numbers may be swapped.`);
    }
  }

  // Lemak + otot + tulang harus sama dengan berat
  const lemak = lemakDariMassa(d);
  if (d.bodyFatPct != null && lemak != null && Math.abs(lemak - d.bodyFatPct) > 1) {
    masalah.push(`Body fat ${d.bodyFatPct}% doesn’t match the weight, muscle and bone mass (should be about ${lemak}%). Check those numbers.`);
  }

  if (d.beratKg != null && d.muscleMassKg != null && d.muscleMassKg >= d.beratKg) {
    masalah.push("Muscle mass can’t be larger than body weight.");
  }
  if (d.beratKg != null && d.boneMassKg != null && d.boneMassKg > d.beratKg * 0.1) {
    peringatan.push("Bone mass looks too high for that weight. Check it.");
  }
  if (d.bodyFatPct != null && d.bodyWaterPct != null && d.bodyFatPct + d.bodyWaterPct > 100) {
    masalah.push("Body fat plus body water is over 100%.");
  }

  // Metabolic age memang tidak selalu tampil (halaman "Data entry completed"), jadi tidak dianggap gagal baca
  const kosong = RENTANG.filter((r) => r.kunci !== "beratKg" && r.kunci !== "metabolicAge" && d[r.kunci] == null).map((r) => r.nama);
  if (kosong.length > 0) peringatan.push(`Couldn’t read: ${kosong.join(", ")}.`);

  if (d.tanggal && !/^\d{4}-\d{2}-\d{2}$/.test(d.tanggal)) peringatan.push("Unclear date format, using the current time.");

  return { masalah, peringatan };
}

/** Waktu ukur dari layar (WIB). Kalau nggak ada atau di masa depan, pakai sekarang. */
export function waktuUkur(d: Pick<KomposisiBaca, "tanggal" | "jam">, sekarang: Date = new Date()): string {
  if (d.tanggal && /^\d{4}-\d{2}-\d{2}$/.test(d.tanggal)) {
    const jam = d.jam && /^\d{1,2}:\d{2}$/.test(d.jam) ? d.jam.padStart(5, "0") : "07:00";
    const t = new Date(`${d.tanggal}T${jam}:00+07:00`);
    if (!Number.isNaN(t.getTime()) && t.getTime() <= sekarang.getTime() + 3_600_000) return t.toISOString();
  }
  return sekarang.toISOString();
}
