import { tglPendek } from "@/lib/time.ts";
import type { Note } from "@/lib/catatan/db.ts";
import type { NoteView } from "./KartuNote.tsx";

export const toNoteView = (n: Note): NoteView => ({ id: n.id, kind: n.kind, body: n.body, tags: n.tags, pinned: n.pinned, archived: n.archived, tanggal: tglPendek(n.createdAt.slice(0, 10)) });

export const MOOD_LABEL = ["", "Rough", "Meh", "Okay", "Good", "Great"];

export function teksAlerts(a: number[]): string {
  const n = (x: number) => (x === 0 ? "on the day" : x === 1 ? "1 day before" : x === 7 ? "1 week before" : `${x} days before`);
  return `Telegram: ${[...a].sort((x, y) => x - y).map(n).join(", ")}`;
}
