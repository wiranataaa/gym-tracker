import { requireOwner } from "@/lib/auth.ts";
import { infoKejadian, listReminders } from "@/lib/catatan/db.ts";
import { kapanTeks } from "@/lib/catatan/waktu.ts";
import { addDays, tglLengkap, tglPendek, todayWIB } from "@/lib/time.ts";
import { BarisReminder, type ReminderView } from "../BarisReminder.tsx";
import { FormReminder } from "../FormReminder.tsx";
import { setupCatatan } from "../SetupCatatan.tsx";
import { teksAlerts } from "../util.ts";

export const dynamic = "force-dynamic";

export default async function PengingatPage() {
  await requireOwner();
  const setup = await setupCatatan("Reminders");
  if (setup) return setup;

  const today = todayWIB();
  const semua = await listReminders();
  const view = (r: (typeof semua)[number]): ReminderView & { urut: string } => {
    const info = infoKejadian(r, today);
    return {
      id: r.id, title: r.title, note: r.note, tanggalLabel: tglPendek(info.tanggal) + (info.tanggal.slice(0, 4) !== today.slice(0, 4) ? ` ${info.tanggal.slice(0, 4)}` : ""),
      kapan: kapanTeks(info.tanggal, today), jam: r.time, ulang: r.repeat, alerts: teksAlerts(r.alerts), selesai: r.done, terlewat: info.terlewat, urut: info.tanggal,
    };
  };
  const aktif = semua.filter((r) => !r.done).map(view).sort((a, b) => (a.urut < b.urut ? -1 : 1));
  const terlewat = aktif.filter((r) => r.terlewat);
  const mendatang = aktif.filter((r) => !r.terlewat);
  const selesai = semua.filter((r) => r.done).map(view).sort((a, b) => (a.urut < b.urut ? 1 : -1)).slice(0, 15);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Reminders</h1>
      <FormReminder besok={addDays(today, 1)} />

      {terlewat.length > 0 && (
        <div className="space-y-2">
          <p className="px-1 text-sm font-medium text-amber-200">Overdue</p>
          {terlewat.map((r) => (
            <BarisReminder key={`${r.id}-${r.urut}`} r={r} />
          ))}
        </div>
      )}

      <div className="space-y-2">
        <p className="px-1 text-sm font-medium text-slate-300">Upcoming</p>
        {mendatang.length === 0 ? (
          <div className="rounded-2xl border border-white/5 bg-white/[0.04] p-5 text-center text-sm text-slate-400">
            Nothing scheduled. Add one above, or on Telegram: /remind fri call the dentist
          </div>
        ) : (
          mendatang.map((r) => <BarisReminder key={`${r.id}-${r.urut}`} r={r} />)
        )}
      </div>

      {selesai.length > 0 && (
        <details className="space-y-2">
          <summary className="cursor-pointer px-1 text-sm text-slate-400">Done ({selesai.length})</summary>
          <div className="mt-2 space-y-2">
            {selesai.map((r) => (
              <BarisReminder key={`${r.id}-done`} r={r} />
            ))}
          </div>
        </details>
      )}
      <p className="px-1 text-xs text-slate-500">Today is {tglLengkap(today)}.</p>
    </div>
  );
}
