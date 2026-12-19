import type { ReactNode } from "react";

/** Ikon garis tipis yang konsisten (pengganti emoji). Warna mengikuti teks sekitarnya. */
const BENTUK: Record<string, ReactNode> = {
  gym: <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9.5v5M20.5 9.5v5M6.5 12h11" />,
  riwayat: <path d="M8.5 6h12M8.5 12h12M8.5 18h12M3.5 6h.01M3.5 12h.01M3.5 18h.01" />,
  makan: <path d="M5 3v6a2.2 2.2 0 0 0 4.4 0V3M7.2 3v18M17.5 21V3c-2.3.9-4 3.6-4 7.2 0 2.1 1.4 3.3 4 3.3" />,
  progres: <path d="M3 17l6-6 4 4 8-8M15 7h6v6" />,
  badan: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="4.5" />
      <path d="M8 10.2a4 4 0 0 1 8 0M12 10.2l1.9-2" />
    </>
  ),
  struk: <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9.5 8h5M9.5 12h5" />,
  pemasukan: (
    <>
      <rect x="2.5" y="6" width="19" height="12" rx="2.5" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M6 12h.01M18 12h.01" />
    </>
  ),
  budget: (
    <>
      <path d="M20.5 13.5A8.5 8.5 0 1 1 10.5 3.5v8.5z" />
      <path d="M14 3.8A8.5 8.5 0 0 1 20.2 10H14z" />
    </>
  ),
  goals: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r=".6" />
    </>
  ),
  rekening: <path d="M3 9.5L12 4l9 5.5M5.5 10v8M10 10v8M14 10v8M18.5 10v8M3 20.5h18" />,
  ringkasan: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.8" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.8" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.8" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.8" />
    </>
  ),
  pengaturan: (
    <>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </>
  ),
  tukar: <path d="M7 4L3.5 7.5 7 11M3.5 7.5h17M17 13l3.5 3.5L17 20M20.5 16.5h-17" />,
  rumah: <path d="M3.5 11L12 4l8.5 7M5.5 9.5V20h13V9.5M10 20v-5h4v5" />,
  dompet: (
    <>
      <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3" />
      <path d="M4 7.5V17a2 2 0 0 0 2 2h13.5a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1H6.5A2.5 2.5 0 0 1 4 7.5z" />
      <path d="M16.5 13.5h.01" />
    </>
  ),
  catatan: <path d="M6 3.5h8.5L19 8v12.5H6zM14 3.5V8h5M9.5 12.5h6M9.5 16h4" />,
  jurnal: <path d="M5.5 4.5A1.5 1.5 0 0 1 7 3h12v15H7a1.5 1.5 0 0 0-1.5 1.5zM5.5 19.5A1.5 1.5 0 0 0 7 21h12v-3M9.5 7.5h6M9.5 11h4" />,
  pengingat: <path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15zM10 21a2 2 0 0 0 4 0" />,
  tugas: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3.5" />
      <path d="M8.5 12.2l2.4 2.4 4.6-4.9" />
    </>
  ),
  hariini: (
    <>
      <circle cx="12" cy="12" r="3.8" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" />
    </>
  ),
  keluar: <path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14M10 8l-4 4 4 4M6 12h10" />,
};

export type NamaIkon = keyof typeof BENTUK;

export function Ikon({ nama, className = "h-[22px] w-[22px]" }: { nama: NamaIkon; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {BENTUK[nama]}
    </svg>
  );
}
