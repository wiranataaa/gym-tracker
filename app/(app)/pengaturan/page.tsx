import { requireOwner } from "@/lib/auth.ts";
import { keluar } from "../actions.ts";
import { ambilPengaturanKunci, listPasskey } from "@/lib/kunci/db.ts";
import { KartuKunci } from "./KartuKunci.tsx";
import { TombolKembali } from "../_components/TombolKembali.tsx";
import { ambilPengaturan, biayaBulanIni } from "@/lib/pengaturan/db.ts";
import { fmtInt, todayWIB } from "@/lib/time.ts";
import { cekDeload } from "@/lib/report/deloadCek.ts";
import { FormPengaturan } from "./FormPengaturan.tsx";
import { KartuDeload } from "./KartuDeload.tsx";
import { KartuProgram } from "./KartuProgram.tsx";
import { daftarProgram, semuaGerakan } from "@/lib/program/atur.ts";

// Perkiraan kurs buat tampilan saja; biaya aslinya dalam USD di tagihan Anthropic.
const KURS_IDR = 16500;

const EKSPOR = [
  { jenis: "latihan", judul: "Workout history", ket: "Every set: date, exercise, weight, reps, RPE" },
  { jenis: "nutrisi", judul: "Meal history", ket: "Every meal: calories, protein, carbs, fat, items" },
  { jenis: "timbangan", judul: "Weigh-in history", ket: "Weight, body fat, muscle, and weigh-in condition" },
  { jenis: "uang", judul: "Money entries", ket: "Every expense, income, and transfer: amount, category, account" },
];

export default async function PengaturanPage() {
  await requireOwner();
  const today = todayWIB();
  const [awal, biaya, deload, program, gerakan, kunci, passkeys] = await Promise.all([ambilPengaturan(), biayaBulanIni(today), cekDeload(today), daftarProgram(), semuaGerakan(), ambilPengaturanKunci(), listPasskey()]);

  return (
    <div className="space-y-4">
      <div>
        <TombolKembali />
        <h1 className="text-2xl font-semibold">Settings</h1>
      </div>

      <KartuDeload aktif={deload.aktif} sampai={deload.sampai} perlu={deload.perlu} alasan={deload.alasan} />

      <FormPengaturan awal={awal} />

      <KartuProgram hari={program} gerakan={gerakan} />

      <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
        <p className="font-medium">AI cost this month</p>
        <p className="text-2xl font-semibold">
          ${biaya.total.toFixed(3)} <span className="text-base font-normal text-slate-400">≈ Rp {fmtInt(biaya.total * KURS_IDR)}</span>
        </p>
        {biaya.fitur.length === 0 ? (
          <p className="text-sm text-slate-400">No AI usage this month yet.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {biaya.fitur.map((f) => (
              <li key={f.fitur} className="flex items-center justify-between gap-3 rounded-xl bg-white/5 px-3 py-2.5">
                <span>
                  {f.label}
                  <span className="block text-xs text-slate-500">
                    {f.panggilan} calls · {fmtInt(f.tokenMasuk)} tokens in · {fmtInt(f.tokenKeluar)} out
                  </span>
                </span>
                <span className="shrink-0">${f.usd.toFixed(3)}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-slate-500">Estimated from token counts (rate about Rp {fmtInt(KURS_IDR)}/US$). Exact figures are in Anthropic Console → Usage.</p>
      </section>

      <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
        <p className="font-medium">Export to CSV (Google Sheets)</p>
        <p className="text-xs text-slate-400">Download, then in Google Sheets choose File → Import → Upload.</p>
        <div className="space-y-2">
          {EKSPOR.map((e) => (
            <a key={e.jenis} href={`/api/export/${e.jenis}`} className="block rounded-xl bg-white/10 px-4 py-3 active:bg-white/20">
              <span className="font-medium">{e.judul}</span>
              <span className="block text-xs text-slate-400">{e.ket}</span>
            </a>
          ))}
        </div>
      </section>

      <KartuKunci siap={kunci.siap} aktif={kunci.aktif} idleMenit={kunci.idleMenit} hp={passkeys.map((p) => ({ id: p.id, nama: p.name, dibuat: p.createdAt.slice(0, 10), terakhir: p.lastUsedAt ? p.lastUsedAt.slice(0, 10) : null }))} />

      <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
        <p className="font-medium">Account</p>
        <form action={keluar}>
          <button className="w-full rounded-xl bg-red-500/15 px-4 py-3 text-red-200 active:bg-red-500/25">Log out</button>
        </form>
      </section>
    </div>
  );
}
