import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/auth.ts";
import { fmtInt, tglPendek } from "@/lib/time.ts";
import { getSessionDetail } from "@/lib/workout/history.ts";
import { getCardioDetail } from "@/lib/workout/db.ts";
import { teksKardio } from "@/lib/program/kardioDetail.ts";
import { ambilKesimpulanView } from "@/lib/workout/kesimpulan.ts";
import { KesimpulanAI } from "../../_components/KesimpulanAI.tsx";
import { BarisSet } from "./BarisSet.tsx";
import { HapusSesi } from "./HapusSesi.tsx";

// Tombol kesimpulan memanggil AI lewat Server Action di halaman ini
export const maxDuration = 60;

export default async function DetailSesiPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOwner();
  const { id } = await params;
  const sessionId = Number(id);
  if (!Number.isInteger(sessionId) || sessionId <= 0) notFound();

  const s = await getSessionDetail(sessionId);
  if (!s) notFound();

  const working = s.exercises.flatMap((e) => e.sets.filter((x) => !x.isWarmup));
  const volume = working.reduce((a, x) => a + x.weightKg * x.reps, 0);
  const [kesimpulan, kardio] = await Promise.all([
    s.status === "selesai" ? ambilKesimpulanView(s.id, s.date, working.length) : Promise.resolve(null),
    s.cardioMin ? getCardioDetail([s.id]) : Promise.resolve(new Map()),
  ]);

  return (
    <div className="space-y-4">
      <Link href="/riwayat" className="text-sm text-slate-400">
        ← History
      </Link>

      <div>
        <h1 className="text-2xl font-semibold">{s.dayName}</h1>
        <p className="text-sm text-slate-400">
          {tglPendek(s.date)}
          {s.mode === "singkat" ? " · short version" : ""} · {working.length} sets · {fmtInt(volume)} kg
          {s.energy ? ` · energy ${s.energy}/5` : ""}
        </p>
      </div>

      {kesimpulan && <KesimpulanAI key={s.id} data={kesimpulan} />}

      {s.exercises.length === 0 && <p className="text-sm text-slate-400">No sets in this session.</p>}

      {s.exercises.map((e) => (
        <section key={e.exerciseId} className="rounded-2xl border border-white/5 bg-white/[0.04] p-4">
          <p className="mb-2 font-medium">{e.name}</p>
          <div className="space-y-1">
            {e.sets.map((x, i) => (
              <BarisSet key={x.id} nomor={i + 1} set={x} />
            ))}
          </div>
        </section>
      ))}

      {s.cardioMin ? (
        <section className="rounded-2xl border border-white/5 bg-white/[0.04] p-4">
          <p className="font-medium">🚶 Cardio</p>
          <p className="mt-1 text-sm text-slate-300">{teksKardio(s.cardioMin, kardio.get(s.id) ?? null)}</p>
        </section>
      ) : null}

      <HapusSesi id={s.id} />
    </div>
  );
}
