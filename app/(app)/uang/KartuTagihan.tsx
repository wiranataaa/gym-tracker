import Link from "next/link";
import { fmtRp } from "@/lib/finance/uang.ts";
import type { RingkasTagihan } from "@/lib/finance/tagihan.ts";
import { tglPendek } from "@/lib/time.ts";

const teksHari = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);

/** Tagihan paylater yang akan datang, dikelompokkan per tanggal jatuh tempo. */
export function KartuTagihan({ tagihan, tautan }: { tagihan: RingkasTagihan; tautan?: boolean }) {
  if (tagihan.total === 0) return null;
  return (
    <section className="space-y-3 rounded-2xl border border-amber-300/15 bg-amber-400/[0.06] p-4">
      <div className="flex items-baseline justify-between">
        <p className="text-sm font-medium text-amber-100">💳 Paylater bills</p>
        <p className="text-sm font-semibold text-amber-100">{fmtRp(tagihan.total)}</p>
      </div>
      {tagihan.grup.map((g) => (
        <div key={g.jatuhTempo} className="space-y-1">
          <p className="flex items-baseline justify-between text-sm">
            <span className="font-medium">
              {tglPendek(g.jatuhTempo)} <span className={`text-xs ${g.hariLagi <= 3 ? "text-amber-200" : "text-slate-400"}`}>({teksHari(g.hariLagi)})</span>
            </span>
            <b>{fmtRp(g.total)}</b>
          </p>
          {g.item.map((i) => (
            <p key={i.akunId} className="flex justify-between pl-3 text-xs text-slate-300">
              <span>{i.nama}</span>
              <span>{fmtRp(i.jumlah)}</span>
            </p>
          ))}
        </div>
      ))}
      {tagihan.tanpaTanggal.length > 0 && (
        <p className="text-xs text-slate-400">
          ❔ No due date set for {tagihan.tanpaTanggal.map((x) => `${x.nama} (${fmtRp(x.jumlah)})`).join(", ")}. Set it under Accounts → Set.
        </p>
      )}
      <p className="text-xs text-slate-500">When you pay one off (a transfer from your account to the paylater), it drops out. New purchases after that land on the next due date.</p>
      {tautan && (
        <Link href="/uang/rekening" className="block text-xs text-amber-200 underline">
          Open Accounts →
        </Link>
      )}
    </section>
  );
}
