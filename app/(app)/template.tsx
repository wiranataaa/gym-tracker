// Template dibuat ulang tiap pindah halaman, jadi isi halaman selalu muncul dengan animasi halus.
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
