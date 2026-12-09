import Link from "next/link";
import { tanggalAdaKesimpulan } from "@/lib/ai/summary.ts";
import { requireOwner } from "@/lib/auth.ts";
import { daftarKardioBebas } from "@/lib/kardio/db.ts";
import { teksKardio } from "@/lib/program/kardioDetail.ts";
import { addDays, fmtInt, tglPendek, todayWIB } from "@/lib/time.ts";
import { getCardioDetail } from "@/lib/workout/db.ts";
import { listSessions } from "@/lib/workout/history.ts";
import { gabungRiwayat } from "@/lib/workout/riwayatGabung.ts";

export default async function RiwayatPage() {
  await requireOwner();
  const today = todayWIB();
  const sessions = await listSessions();
  // Kardio hari istirahat sejak sesi tertua yang tampil (atau 90 hari terakhir kalau belum ada sesi)
  const dari = sessions.length > 0 ? sessions[sessions.length - 1].date : addDays(today, -90);
  const [adaKesimpulan, kardioBebas, detailSesi] = await Promise.all([
    tanggalAdaKesimpulan(sessions.map((s) => s.date)),
    daftarKardioBebas(dari, today),
    getCardioDetail(sessions.filter((s) => s.cardioMin).map((s) => s.id)),
  ]);
  const items = gabungRiwayat(sessions, kardioBebas);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">History</h1>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-white/5 bg-white/[0.04] p-5 text-center text-sm text-slate-400">
          No workouts logged yet. Start from the <b className="text-slate-200">Today</b>.
        </div>
      ) : (
        <ul className="space-y-2">
          {items.map((it) =>
            it.jenis === "kardio" ? (
              <li key={`k-${it.tanggal}`} className="flex items-center justify-between rounded-2xl border border-white/5 bg-white/[0.04] p-4">
                <div>
                  <p className="font-medium">🚶 Rest-day cardio</p>
                  <p className="text-sm text-slate-400">{tglPendek(it.tanggal)} · treadmill</p>
                </div>
                <div className="text-right text-sm">
                  <p>{it.kardio.menit} min</p>
                  <p className="text-slate-400">{teksKardio(it.kardio.menit, it.kardio).split(" · ").slice(1).join(" · ") || "no incline/speed"}</p>
                </div>
              </li>
            ) : (
              <li key={it.sesi.id}>
                <Link
                  href={`/riwayat/${it.sesi.id}`}
                  className="flex items-center justify-between rounded-2xl border border-white/5 bg-white/[0.04] p-4 active:bg-white/10"
                >
                  <div>
                    <p className="font-medium">{it.sesi.dayName}</p>
                    <p className="text-sm text-slate-400">
                      {tglPendek(it.sesi.date)}
                      {it.sesi.mode === "singkat" ? " · short" : ""}
                      {it.sesi.status === "berjalan" ? " · unfinished" : ""}
                    </p>
                    {it.sesi.cardioMin ? (
                      <p className="mt-0.5 text-xs text-slate-300">🚶 {teksKardio(it.sesi.cardioMin, detailSesi.get(it.sesi.id) ?? null)}</p>
                    ) : null}
                    {it.sesi.status === "selesai" && (
                      <p className={`mt-0.5 text-xs ${adaKesimpulan.has(it.sesi.date) ? "text-emerald-300" : "text-slate-500"}`}>
                        {adaKesimpulan.has(it.sesi.date) ? "🧠 AI summary" : "No AI summary yet"}
                      </p>
                    )}
                  </div>
                  <div className="text-right text-sm">
                    <p>{it.sesi.totalSets} sets</p>
                    <p className="text-slate-400">
                      {fmtInt(it.sesi.volumeKg)} kg{it.sesi.energy ? ` · ⚡${it.sesi.energy}/5` : ""}
                    </p>
                  </div>
                </Link>
              </li>
            ),
          )}
        </ul>
      )}
    </div>
  );
}
