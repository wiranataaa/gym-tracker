// Data awal di database (nama program, kelompok otot, alat, takaran suplemen) ditulis dalam bahasa
// Indonesia. Tampilannya diterjemahkan di sini; nilai di database nggak perlu diubah.

const PROGRAM: [RegExp, string][] = [
  [/\bKardio\b/g, "Cardio"],
  [/\bRingan\b/g, "Light"],
];

export const namaProgram = (nama: string): string => PROGRAM.reduce((s, [dari, ke]) => s.replace(dari, ke), nama);

const OTOT: Record<string, string> = {
  Kaki: "Legs",
  Dada: "Chest",
  Punggung: "Back",
  Bahu: "Shoulders",
  "Bahu belakang": "Rear delts",
  "Hamstring & glutes": "Hamstrings & glutes",
  Glutes: "Glutes",
  Bisep: "Biceps",
  Trisep: "Triceps",
  Perut: "Abs",
  Betis: "Calves",
  Lainnya: "Other",
};

export const namaOtot = (otot: string): string => OTOT[otot] ?? otot;

const ALAT: Record<string, string> = { "Bangku decline": "Decline bench" };

export const namaAlat = (alat: string): string => ALAT[alat] ?? alat;

export const takaran = (teks: string): string => teks.replace(/sendok teh/g, "teaspoon").replace(/sendok makan/g, "tablespoon");
