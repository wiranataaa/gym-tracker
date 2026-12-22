import { statusKunci } from "@/lib/kunci/status.ts";
import { LayarKunci } from "./_components/LayarKunci.tsx";
import { PenjagaKunci } from "./_components/PenjagaKunci.tsx";
import { GearGym, HeaderKiri, MenuBawah } from "./_components/Shell.tsx";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const kunci = await statusKunci();
  // Terkunci: tampilkan hanya layar kunci (isi halaman tidak ikut dikirim)
  if (kunci.terkunci) return <LayarKunci panjang={kunci.panjangPin} />;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col">
      {kunci.aktif && <PenjagaKunci idleMenit={kunci.idleMenit} sisaMs={kunci.sisaMs} />}
      {/* pt = area aman atas (poni/status bar iPhone) */}
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-white/[0.06] bg-[#0a0d12]/80 px-5 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-xl">
        <HeaderKiri />
        <div className="flex items-center gap-1">
          <GearGym />
        </div>
      </header>

      {/* pb = tinggi menu bawah (±4rem) + area aman bawah (garis home iPhone) + napas */}
      <main className="flex-1 px-4 pt-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))]">{children}</main>
      <MenuBawah />
    </div>
  );
}
