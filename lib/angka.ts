// Parsing for number fields. The iPhone decimal keypad shows a comma in the Indonesian locale,
// so both "74,5" and "74.5" must work, including half-typed values like "74,".

/** Keep only digits and a single decimal separator (shown the way the user typed it). */
export function saringAngka(teks: string): string {
  let pemisah = false;
  let hasil = "";
  for (const c of teks) {
    if (c >= "0" && c <= "9") hasil += c;
    else if ((c === "," || c === ".") && !pemisah) {
      hasil += c;
      pemisah = true;
    }
  }
  return hasil.slice(0, 8);
}

/** "74" / "74,5" / "74." -> number; empty or only a separator -> null. */
export function bacaAngka(teks: string): number | null {
  const s = teks.trim().replace(",", ".");
  if (!/\d/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export const jepit = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(n * 100) / 100));

/**
 * While typing, only pass a value on once it is inside the allowed range (typing "7" on the way
 * to "74" must not snap to the minimum). Returns null when the text isn't a usable value yet.
 */
export function nilaiSaatKetik(teks: string, min: number, max: number): number | null {
  const n = bacaAngka(teks);
  return n != null && n >= min && n <= max ? jepit(n, min, max) : null;
}
