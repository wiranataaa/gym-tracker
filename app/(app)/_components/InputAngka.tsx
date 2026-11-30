"use client";

import { useState } from "react";
import { bacaAngka, saringAngka } from "@/lib/angka.ts";

/** Kolom angka biasa yang boleh kosong. Teks yang diketik dipertahankan, jadi koma desimal nggak hilang. */
export function InputAngka({ value, onChange, className }: { value: number | null; onChange: (n: number | null) => void; className?: string }) {
  const [ketik, setKetik] = useState<string | null>(null);
  return (
    <input
      type="text"
      inputMode="decimal"
      enterKeyHint="done"
      value={ketik ?? (value == null ? "" : String(value))}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const bersih = saringAngka(e.target.value);
        setKetik(bersih);
        onChange(bacaAngka(bersih));
      }}
      onBlur={() => setKetik(null)}
      className={className}
    />
  );
}
