// Bikin gerakan sendiri (yang belum ada di daftar). Murni kode: validasi + nilai bawaan yang masuk akal.
// Nilai kelompok otot disimpan dalam bahasa Indonesia (sama dengan data awal); tampilannya lewat namaOtot().

export const OTOT_PILIHAN = ["Dada", "Punggung", "Bahu", "Bahu belakang", "Bisep", "Trisep", "Kaki", "Hamstring & glutes", "Glutes", "Betis", "Perut", "Lainnya"] as const;

export const ALAT_PILIHAN = [
  "Dumbbell",
  "Dumbbell + bench",
  "Barbell",
  "Barbell + bench",
  "Barbell + rack",
  "Smith machine",
  "Smith machine + bench",
  "Cable machine",
  "Machine",
  "Leg press",
  "Bodyweight",
] as const;

const OTOT_BAWAH = new Set(["Kaki", "Hamstring & glutes", "Glutes", "Betis"]);

export type InputGerakan = {
  name: string;
  muscleGroup: string;
  kind: "compound" | "isolation";
  equipment: string;
  /** kosong = pakai bawaan dari alat */
  incrementKg?: number | null;
};

export type BarisGerakan = {
  name: string;
  aliases: string[];
  muscle_group: string;
  kind: "compound" | "isolation";
  body_region: "upper" | "lower";
  equipment: string;
  increment_kg: number;
  is_bodyweight: boolean;
};

export const rapikanNama = (s: string): string => s.replace(/\s+/g, " ").trim();

/** Langkah naik beban bawaan. Pelat di gym Nata kelipatan 2 kg. */
export function langkahBawaan(equipment: string, muscleGroup: string, kind: string): number {
  const alat = equipment.toLowerCase();
  const bawah = OTOT_BAWAH.has(muscleGroup);
  if (alat === "bodyweight") return 2;
  if (alat.startsWith("dumbbell")) return 2;
  if (alat.startsWith("cable")) return kind === "isolation" ? 1 : 2;
  if (alat.startsWith("barbell") || alat.startsWith("smith") || alat.startsWith("leg press")) return bawah ? 4 : 2;
  return bawah ? 4 : 2;
}

/** Singkatan yang biasa diketik di bot: "db bench press", "bb row". */
function aliasDari(nama: string): string[] {
  const kecil = nama.toLowerCase();
  const hasil = new Set([kecil]);
  const singkat = kecil.replace(/^dumbbell\b/, "db").replace(/^barbell\b/, "bb");
  if (singkat !== kecil) hasil.add(singkat);
  return [...hasil];
}

export function siapkanGerakan(input: InputGerakan, namaYangAda: string[]): { ok: true; baris: BarisGerakan } | { ok: false; error: string } {
  const name = rapikanNama(input.name ?? "");
  if (name.length < 3) return { ok: false, error: "Give it a name (at least 3 letters)" };
  if (name.length > 60) return { ok: false, error: "Name is too long (max 60 letters)" };
  if (!/[a-z]/i.test(name)) return { ok: false, error: "The name needs letters" };
  if (namaYangAda.some((n) => n.toLowerCase() === name.toLowerCase())) return { ok: false, error: `"${name}" already exists. Pick it from the list instead.` };
  if (!(OTOT_PILIHAN as readonly string[]).includes(input.muscleGroup)) return { ok: false, error: "Pick a muscle group" };
  if (input.kind !== "compound" && input.kind !== "isolation") return { ok: false, error: "Pick compound or isolation" };
  if (!(ALAT_PILIHAN as readonly string[]).includes(input.equipment)) return { ok: false, error: "Pick the equipment" };
  const inc = input.incrementKg ?? langkahBawaan(input.equipment, input.muscleGroup, input.kind);
  if (!Number.isFinite(inc) || inc <= 0 || inc > 10) return { ok: false, error: "Weight step must be 0.5-10 kg" };
  return {
    ok: true,
    baris: {
      name,
      aliases: aliasDari(name),
      muscle_group: input.muscleGroup,
      kind: input.kind,
      body_region: OTOT_BAWAH.has(input.muscleGroup) ? "lower" : "upper",
      equipment: input.equipment,
      increment_kg: Math.round(inc * 2) / 2,
      is_bodyweight: input.equipment === "Bodyweight",
    },
  };
}
