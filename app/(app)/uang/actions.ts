"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth.ts";
import {
  aturBudget, aturSaldo, buatGoal, buatTx, hapusGoal, hapusSetoran, hapusTx, ingatanKategori, ingatKategori, jadikanUtama, listAkun,
  listKategori, nonaktifkanAkun, tambahAkun, tambahSetoran, ubahGoal, ubahTx, getTx, type Akun,
} from "@/lib/finance/db.ts";
import { parsePesan } from "@/lib/finance/parse.ts";
import { bacaRp, fmtRp } from "@/lib/finance/uang.ts";
import { todayWIB } from "@/lib/time.ts";

type Result = { ok: true; pesan?: string } | { ok: false; error: string };

const refresh = () => revalidatePath("/uang");
const validId = (n: number) => Number.isInteger(n) && n > 0;
const tanggalOk = (t: string) => /^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(Date.parse(t));

/** Catat dari satu baris teks, sama persis dengan di bot ("warteg 25rb bca"). */
export async function catatUangApp(teks: string): Promise<Result> {
  await requireOwner();
  const t = (teks ?? "").trim();
  if (!t) return { ok: false, error: "Type it like: warteg 25rb" };
  if (t.length > 200) return { ok: false, error: "Too long (200 characters max)" };
  const [akun, kategori, ingat] = await Promise.all([listAkun(), listKategori(), ingatanKategori()]);
  const r = parsePesan(t, { akun, kategori, ingat, today: todayWIB() });
  if (!r.ok) return { ok: false, error: r.alasan };
  if (r.jenis === "tabung") return { ok: false, error: "To set money aside for a goal, use the Goals section below" };
  await buatTx({ tanggal: r.tanggal, jenis: r.jenis, jumlah: r.jumlah, akunId: r.akunId!, keAkunId: r.keAkunId, kategoriId: r.kategoriId, catatan: r.catatan, sumber: "web" });
  refresh();
  return { ok: true, pesan: `${fmtRp(r.jumlah)} saved` };
}

export async function ubahTxApp(id: number, patch: { kategoriId?: number | null; akunId?: number }): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid data" };
  const tx = await getTx(id);
  if (!tx) return { ok: false, error: "That entry no longer exists" };
  if (patch.akunId !== undefined && !validId(patch.akunId)) return { ok: false, error: "Invalid account" };
  await ubahTx(id, { akunId: patch.akunId, kategoriId: patch.kategoriId });
  if (patch.kategoriId) await ingatKategori(tx.catatan, patch.kategoriId);
  refresh();
  return { ok: true };
}

export async function hapusTxApp(id: number): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid data" };
  await hapusTx(id);
  refresh();
  return { ok: true };
}

export async function aturSaldoApp(akunId: number, teks: string): Promise<Result> {
  await requireOwner();
  if (!validId(akunId)) return { ok: false, error: "Invalid account" };
  const t = (teks ?? "").trim();
  const n = t === "0" ? 0 : bacaRp(t);
  if (n == null) return { ok: false, error: "Type an amount like 3.500.000 or 3,5jt" };
  const ok = await aturSaldo(akunId, n);
  if (!ok) return { ok: false, error: "Account not found" };
  refresh();
  return { ok: true };
}

export async function tambahAkunApp(nama: string, jenis: Akun["kind"]): Promise<Result> {
  await requireOwner();
  if (!["bank", "paylater", "cash"].includes(jenis)) return { ok: false, error: "Invalid type" };
  const r = await tambahAkun(nama, jenis);
  if (!r.ok) return r;
  refresh();
  return { ok: true };
}

export async function nonaktifAkunApp(id: number): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid account" };
  await nonaktifkanAkun(id);
  refresh();
  return { ok: true };
}

export async function akunUtamaApp(id: number): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid account" };
  await jadikanUtama(id);
  refresh();
  return { ok: true };
}

export async function aturBudgetApp(kategoriId: number, teks: string): Promise<Result> {
  await requireOwner();
  if (!validId(kategoriId)) return { ok: false, error: "Invalid category" };
  const t = (teks ?? "").trim();
  if (t === "" || t === "0") {
    await aturBudget(kategoriId, null);
  } else {
    const n = bacaRp(t);
    if (n == null) return { ok: false, error: "Type an amount like 2.000.000 or 2jt" };
    await aturBudget(kategoriId, n);
  }
  refresh();
  return { ok: true };
}

export async function buatGoalApp(input: { name: string; icon: string; target: string; deadline: string }): Promise<Result> {
  await requireOwner();
  const name = (input.name ?? "").trim();
  if (!name) return { ok: false, error: "Give the goal a name" };
  const target = bacaRp(input.target ?? "");
  if (target == null) return { ok: false, error: "Type the target like 25.000.000 or 25jt" };
  const deadline = input.deadline ? input.deadline : null;
  if (deadline && !tanggalOk(deadline)) return { ok: false, error: "Invalid deadline" };
  await buatGoal({ name, icon: input.icon, targetIdr: target, deadline });
  refresh();
  return { ok: true };
}

export async function ubahGoalApp(id: number, input: { name: string; icon: string; target: string; deadline: string; isDone: boolean }): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid goal" };
  const name = (input.name ?? "").trim();
  const target = bacaRp(input.target ?? "");
  if (!name || target == null) return { ok: false, error: "Check the name and target" };
  if (input.deadline && !tanggalOk(input.deadline)) return { ok: false, error: "Invalid deadline" };
  await ubahGoal(id, { name, icon: input.icon, targetIdr: target, deadline: input.deadline || null, isDone: input.isDone });
  refresh();
  return { ok: true };
}

export async function hapusGoalApp(id: number): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid goal" };
  await hapusGoal(id);
  refresh();
  return { ok: true };
}

export async function setoranApp(goalId: number, teks: string, ambil: boolean): Promise<Result> {
  await requireOwner();
  if (!validId(goalId)) return { ok: false, error: "Invalid goal" };
  const n = bacaRp(teks ?? "");
  if (n == null) return { ok: false, error: "Type an amount like 500.000 or 500rb" };
  await tambahSetoran(goalId, ambil ? -n : n, todayWIB(), ambil ? "withdrawn" : null);
  refresh();
  return { ok: true };
}

export async function hapusSetoranApp(id: number): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid entry" };
  await hapusSetoran(id);
  refresh();
  return { ok: true };
}
