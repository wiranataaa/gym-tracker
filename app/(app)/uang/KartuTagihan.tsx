import Link from "next/link";
import { fmtRp } from "@/lib/finance/uang.ts";
import type { RingkasTagihan } from "@/lib/finance/tagihan.ts";
import { tglPendek } from "@/lib/time.ts";

const teksHari = (n: number) => (n < 0 ? `${-n} day${n === -1 ? "" : "s"} overdue` : n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);
const MAKS = 4;

/** Tagihan paylater yang akan datang per tanggal jatuh tempo, plus sisa cicilan. */
export function KartuTagihan({ tagihan, tautan }: { tagihan: RingkasTagihan; tautan?: boolean }) {
  if (tagihan.total === 0) return null;
  const tampil = tagihan.grup.slice(0, MAKS);
  const sisa = tagihan.grup.slice(MAKS);
  return (
    <section className="space-y-3 rounded-2xl border border-amber-300/15 bg-amber-400/[0.06] p-4">
      <div className="flex items-baseline justify-between">
        <p className="text-sm font-medium text-amber-100">💳 Paylater bills</p>
        <p className="text-xs text-slate-400">
          total owed <b className="text-sm text-amber-100">{fmtRp(tagihan.total)}</b>
        </p>
      </div>
      {tampil.map((g) => (
        <div key={g.jatuhTempo} className="space-y-1">
          <p className="flex items-baseline justify-between text-sm">
            <span className="font-medium">
              {tglPendek(g.jatuhTempo)} <span className={`text-xs ${g.hariLagi <= 3 ? "text-amber-200" : "text-slate-400"}`}>({teksHari(g.hariLagi)})</span>
            </span>
            <b>{fmtRp(g.total)}</b>
          </p>
          {g.item.map((i) => (
            <div key={i.akunId} className="pl-3 text-xs text-slate-300">
              <p className="flex justify-between">
                <span>{i.nama}</span>
                <span>{fmtRp(i.jumlah)}</span>
              </p>
              {(i.rincian.length > 1 || i.rincian[0]?.label !== "Purchases") && <p className="text-slate-500">{i.rincian.map((r) => r.label).join(" · ")}</p>}
            </div>
          ))}
        </div>
      ))}
      {sisa.length > 0 && (
        <p className="text-xs text-slate-400">
          …and {sisa.length} more due date{sisa.length === 1 ? "" : "s"} until {tglPendek(sisa[sisa.length - 1].jatuhTempo)} ({fmtRp(sisa.reduce((a, g) => a + g.total, 0))})
        </p>
      )}
      {tagihan.cicilan.length > 0 && (
        <div className="space-y-0.5 border-t border-white/10 pt-2 text-xs text-slate-300">
          <p className="text-slate-400">📆 Installments left</p>
          {tagihan.cicilan.map((c) => (
            <p key={c.rencanaId} className="flex justify-between gap-2">
              <span className="min-w-0 truncate">
                {c.akunNama} · {c.catatan || "installment"}
              </span>
              <span className="shrink-0">
                {c.sisaBulan} mo · {fmtRp(c.sisaJumlah)}
              </span>
            </p>
          ))}
        </div>
      )}
      {tagihan.tanpaTanggal.length > 0 && (
        <p className="text-xs text-slate-400">
          ❔ No due date set for {tagihan.tanpaTanggal.map((x) => `${x.nama} (${fmtRp(x.jumlah)})`).join(", ")}. Set it under Accounts → Set.
        </p>
      )}
      {tagihan.tidakCocok.map((m) => (
        <p key={m.akunId} className="text-xs text-amber-200">
          ⚠️ {m.nama}: the installment schedule is {fmtRp(m.kelebihan)} more than the debt you set. Check its balance under Accounts.
        </p>
      ))}
      <p className="text-xs text-slate-500">Paying a bill (a transfer from your account to the paylater, or the Paid button in the bot) takes it off the oldest due date first. New purchases land on the next due date, or are spread over their installments.</p>
      {tautan && (
        <Link href="/uang/rekening" className="block text-xs text-amber-200 underline">
          Open Accounts →
        </Link>
      )}
    </section>
  );
}
