import Link from "next/link";
import { requireOwner } from "@/lib/auth.ts";
import { daftarTag, listNotes, type JenisNote } from "@/lib/catatan/db.ts";
import { FormNote } from "../FormNote.tsx";
import { KartuNote } from "../KartuNote.tsx";
import { setupCatatan } from "../SetupCatatan.tsx";
import { toNoteView } from "../util.ts";

export const dynamic = "force-dynamic";

const FILTER: { kunci: string; label: string }[] = [
  { kunci: "", label: "All" },
  { kunci: "note", label: "Notes" },
  { kunci: "idea", label: "Ideas" },
  { kunci: "quote", label: "Quotes" },
  { kunci: "pinned", label: "Pinned" },
  { kunci: "arsip", label: "Archive" },
];

type Params = { t?: string; q?: string; tag?: string };

export default async function NotesPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireOwner();
  const setup = await setupCatatan("Notes");
  if (setup) return setup;

  const { t = "", q = "", tag = "" } = await searchParams;
  const jenis = ["note", "idea", "quote"].includes(t) ? (t as JenisNote) : undefined;
  const [notes, tags] = await Promise.all([
    listNotes({ jenis, q, tag: tag || undefined, arsip: t === "arsip", pinned: t === "pinned", limit: 100 }),
    daftarTag(),
  ]);
  const href = (patch: Params) => {
    const p = new URLSearchParams();
    const m = { t, q, tag, ...patch };
    for (const [k, v] of Object.entries(m)) if (v) p.set(k, v);
    const s = p.toString();
    return `/catatan/notes${s ? `?${s}` : ""}`;
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Notes</h1>
      <FormNote />

      <form action="/catatan/notes" className="flex gap-2">
        {t && <input type="hidden" name="t" value={t} />}
        {tag && <input type="hidden" name="tag" value={tag} />}
        <input name="q" defaultValue={q} placeholder="Search your notes" className="min-w-0 flex-1 rounded-xl bg-black/30 px-3 py-3 text-base text-slate-100 outline-none ring-1 ring-white/10 placeholder:text-slate-600 focus:ring-emerald-400/60" />
        <button className="rounded-xl bg-white/10 px-4 font-medium active:bg-white/20">Search</button>
      </form>

      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {FILTER.map((f) => (
          <Link key={f.kunci} href={href({ t: f.kunci })} className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm ${t === f.kunci ? "bg-emerald-400/15 text-emerald-200 ring-1 ring-emerald-300/30" : "bg-white/5 text-slate-400"}`}>
            {f.label}
          </Link>
        ))}
      </div>

      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tag && (
            <Link href={href({ tag: "" })} className="rounded-full bg-emerald-400/15 px-3 py-1 text-xs text-emerald-200">
              #{tag} ×
            </Link>
          )}
          {tags
            .filter((x) => x.tag !== tag)
            .map((x) => (
              <Link key={x.tag} href={href({ tag: x.tag })} className="rounded-full bg-white/5 px-3 py-1 text-xs text-slate-400">
                #{x.tag} <span className="text-slate-600">{x.jumlah}</span>
              </Link>
            ))}
        </div>
      )}

      {notes.length === 0 ? (
        <div className="rounded-2xl border border-white/5 bg-white/[0.04] p-5 text-center text-sm text-slate-400">
          {q || tag || t ? "Nothing matches that." : "No notes yet. Write your first thought above."}
        </div>
      ) : (
        <div className="space-y-2">
          {notes.map((n) => (
            <KartuNote key={`${n.id}-${n.pinned}-${n.archived}-${n.updatedAt}`} n={toNoteView(n)} />
          ))}
        </div>
      )}
    </div>
  );
}
