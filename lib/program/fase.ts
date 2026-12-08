// Fase tujuan: lean bulk (naik berat pelan-pelan) atau recomp (berat dijaga, lemak turun, otot tetap/naik).
// Disimpan di settings.goal_phase (SQL 015). Murni kode.

export type Fase = "bulk" | "recomp";

export const LABEL_FASE: Record<Fase, string> = { bulk: "Lean bulk", recomp: "Recomp" };

export const KET_FASE: Record<Fase, string> = {
  bulk: "Gain weight slowly (+0.3–0.4 kg/week). Calories auto-adjust up if the scale stalls.",
  recomp: "Hold your weight, lose fat, keep building muscle. Calories auto-adjust only if the weight drifts.",
};

/** Recomp: berat dianggap "terjaga" kalau masih di target ± ini. */
export const RENTANG_RECOMP_KG = 1;

export const bacaFase = (x: unknown): Fase => (x === "recomp" ? "recomp" : "bulk");

/** Posisi berat (rata-rata 7 hari) terhadap rentang recomp. */
export function posisiRecomp(rataKg: number, targetKg: number): "di_bawah" | "pas" | "di_atas" {
  if (rataKg < targetKg - RENTANG_RECOMP_KG) return "di_bawah";
  if (rataKg > targetKg + RENTANG_RECOMP_KG) return "di_atas";
  return "pas";
}
