import { BUCKET } from "../nutrition/db.ts";
import { db, must } from "../supabase.ts";
import { bacaFungsi, bacaMetode, type Fungsi, type Metode } from "./metode.ts";
import type { AkunRef, KatRef } from "./parse.ts";
import { kunciIngatan } from "./parse.ts";
import type { BudgetRow } from "./budget.ts";
import type { RencanaCicilan } from "./tagihan.ts";
import { openingUntukTarget, type GoalHitung, type TxHitung } from "./hitung.ts";

// Akses database keuangan. Semua pembacaan aman kalau SQL 016 belum dijalankan (tabelnya belum ada).

export type Akun = AkunRef & { openingIdr: number; isActive: boolean; sort: number; fungsi: Fungsi };
export type Kategori = KatRef & { icon: string; isActive: boolean; sort: number; tetap: boolean; mingguan: boolean; hint: string };
export type Tx = TxHitung & {
  id: number;
  catatan: string | null;
  sumber: "teks" | "foto" | "web";
  fotoPath: string | null;
  status: "draft" | "tersimpan";
  dibuat: string;
  metode: Metode | null;
};
export type Goal = { id: number; name: string; icon: string; targetIdr: number; deadline: string | null; priority: number; isDone: boolean; akunId: number | null; /** rencana tabungan per siklus bulan (null = belum diatur) */ bulanan: number | null };
export type GoalEntry = { id: number; goalId: number; jumlah: number; tanggal: string; catatan: string | null };

type AkunRow = { id: number; name: string; kind: Akun["kind"]; aliases: string[]; opening_idr: number; is_default: boolean; is_active: boolean; sort: number; purpose: string };
type KatRow = { id: number; name: string; kind: Kategori["kind"]; icon: string; keywords: string[]; is_active: boolean; sort: number; is_fixed?: boolean; is_weekly?: boolean; hint?: string };
type TxRow = {
  id: number; tx_date: string; type: Tx["jenis"]; amount_idr: number; account_id: number; to_account_id: number | null; category_id: number | null;
  note: string | null; source: Tx["sumber"]; photo_path: string | null; status: Tx["status"]; created_at: string; payment_method: string | null;
};

const TX_COLS = "id,tx_date,type,amount_idr,account_id,to_account_id,category_id,note,source,photo_path,status,created_at,payment_method";

const toAkun = (r: AkunRow): Akun => ({
  id: r.id, name: r.name, kind: r.kind, aliases: r.aliases ?? [], openingIdr: Number(r.opening_idr), isDefault: r.is_default, isActive: r.is_active, sort: r.sort, fungsi: bacaFungsi(r.purpose),
});
const toKat = (r: KatRow): Kategori => ({
  id: r.id, name: r.name, kind: r.kind, icon: r.icon, keywords: r.keywords ?? [], isActive: r.is_active, sort: r.sort,
  tetap: r.is_fixed ?? false, mingguan: r.is_weekly ?? false, hint: r.hint ?? "",
});
const toTx = (r: TxRow): Tx => ({
  id: r.id, tanggal: r.tx_date, jenis: r.type, jumlah: Number(r.amount_idr), akunId: r.account_id, keAkunId: r.to_account_id, kategoriId: r.category_id,
  catatan: r.note, sumber: r.source, fotoPath: r.photo_path, status: r.status, dibuat: r.created_at, metode: bacaMetode(r.payment_method),
});

/** Tabel Money lengkap? 016 = tabel dasar, 017 = fungsi rekening + cara bayar + tanggal mulai. */
export async function statusKeuangan(): Promise<"ok" | "perlu016" | "perlu017"> {
  const a = await db().from("fin_accounts").select("id").limit(1);
  if (a.error) return "perlu016";
  const b = await db().from("fin_accounts").select("purpose").limit(1);
  const c = await db().from("fin_settings").select("tracking_start").limit(1);
  return b.error || c.error ? "perlu017" : "ok";
}

/** SQL 018 (budget per bulan + ringkasan AI) sudah dijalankan? Fitur lain tetap jalan tanpa ini. */
export async function budgetSiap(): Promise<boolean> {
  const a = await db().from("fin_budgets").select("month").limit(1);
  const b = await db().from("fin_summaries").select("kind").limit(1);
  return !a.error && !b.error;
}

export async function keuanganSiap(): Promise<boolean> {
  return (await statusKeuangan()) === "ok";
}

/** Tanggal mulai pencatatan (null = nggak diatur). */
export async function ambilMulai(): Promise<string | null> {
  const { data, error } = await db().from("fin_settings").select("tracking_start").eq("id", 1).maybeSingle();
  if (error || !data) return null;
  return (data as { tracking_start: string | null }).tracking_start;
}

export async function aturMulai(tanggal: string | null): Promise<void> {
  must(await db().from("fin_settings").upsert({ id: 1, tracking_start: tanggal, updated_at: new Date().toISOString() }).select("id"));
}

export async function listAkun(termasukNonaktif = false): Promise<Akun[]> {
  let q = db().from("fin_accounts").select("id,name,kind,aliases,opening_idr,is_default,is_active,sort,purpose").order("sort").order("id");
  if (!termasukNonaktif) q = q.eq("is_active", true);
  return (must(await q) as AkunRow[]).map(toAkun);
}

export async function listKategori(termasukNonaktif = false): Promise<Kategori[]> {
  const baca = (kolom: string) => {
    let q = db().from("fin_categories").select(kolom).order("kind").order("sort").order("id");
    if (!termasukNonaktif) q = q.eq("is_active", true);
    return q;
  };
  // kolom baru dari SQL 018; sebelum 018 dijalankan, pakai kolom lama saja
  let hasil = await baca("id,name,kind,icon,keywords,is_active,sort,is_fixed,is_weekly,hint");
  if (hasil.error) hasil = await baca("id,name,kind,icon,keywords,is_active,sort");
  return (must(hasil) as unknown as KatRow[]).map(toKat);
}

export async function ingatanKategori(): Promise<Map<string, number>> {
  const { data, error } = await db().from("fin_learned").select("term,category_id");
  if (error || !data) return new Map();
  return new Map((data as { term: string; category_id: number }[]).map((r) => [r.term, r.category_id]));
}

/** Semua transaksi yang sudah disimpan (dibaca per halaman 1000 baris, batas default Supabase). */
export async function semuaTx(): Promise<Tx[]> {
  const out: Tx[] = [];
  for (let from = 0; ; from += 1000) {
    const rows = must(
      await db().from("fin_transactions").select(TX_COLS).eq("status", "tersimpan").order("tx_date").order("id").range(from, from + 999),
    ) as TxRow[];
    out.push(...rows.map(toTx));
    if (rows.length < 1000) break;
  }
  return out;
}

export async function listTxRentang(dari: string, sampai: string, termasukDraft = false): Promise<Tx[]> {
  let q = db().from("fin_transactions").select(TX_COLS).gte("tx_date", dari).lte("tx_date", sampai).order("tx_date", { ascending: false }).order("id", { ascending: false }).limit(500);
  if (!termasukDraft) q = q.eq("status", "tersimpan");
  return (must(await q) as TxRow[]).map(toTx);
}

export async function getTx(id: number): Promise<Tx | null> {
  const { data, error } = await db().from("fin_transactions").select(TX_COLS).eq("id", id).maybeSingle();
  if (error || !data) return null;
  return toTx(data as TxRow);
}

export type TxBaru = {
  tanggal: string;
  jenis: Tx["jenis"];
  jumlah: number;
  akunId: number;
  keAkunId?: number | null;
  kategoriId?: number | null;
  catatan?: string | null;
  sumber?: Tx["sumber"];
  fotoPath?: string | null;
  status?: Tx["status"];
  metode?: Metode | null;
  aiRaw?: unknown;
};

export async function buatTx(t: TxBaru): Promise<Tx> {
  const row = must(
    await db()
      .from("fin_transactions")
      .insert({
        tx_date: t.tanggal,
        type: t.jenis,
        amount_idr: Math.round(t.jumlah),
        account_id: t.akunId,
        to_account_id: t.jenis === "transfer" ? (t.keAkunId ?? null) : null,
        category_id: t.jenis === "transfer" ? null : (t.kategoriId ?? null),
        note: t.catatan?.trim() ? t.catatan.trim().slice(0, 120) : null,
        source: t.sumber ?? "teks",
        photo_path: t.fotoPath ?? null,
        status: t.status ?? "tersimpan",
        payment_method: t.jenis === "transfer" ? null : (t.metode ?? null),
        ai_raw: t.aiRaw ?? null,
      })
      .select(TX_COLS)
      .single(),
  ) as TxRow;
  return toTx(row);
}

export async function ubahTx(id: number, patch: { akunId?: number; kategoriId?: number | null; status?: Tx["status"]; tanggal?: string; jumlah?: number; catatan?: string | null; metode?: Metode | null }): Promise<void> {
  const set: Record<string, unknown> = {};
  if (patch.akunId !== undefined) set.account_id = patch.akunId;
  if (patch.kategoriId !== undefined) set.category_id = patch.kategoriId;
  if (patch.status !== undefined) set.status = patch.status;
  if (patch.metode !== undefined) set.payment_method = patch.metode;
  if (patch.tanggal !== undefined) set.tx_date = patch.tanggal;
  if (patch.jumlah !== undefined) set.amount_idr = Math.round(patch.jumlah);
  if (patch.catatan !== undefined) set.note = patch.catatan?.trim() ? patch.catatan.trim().slice(0, 120) : null;
  if (Object.keys(set).length === 0) return;
  must(await db().from("fin_transactions").update(set).eq("id", id).select("id"));
}

export async function hapusTx(id: number): Promise<void> {
  must(await db().from("fin_transactions").delete().eq("id", id).select("id"));
}

/** Ingat kategori buat catatan ini, supaya lain kali ketebak benar. */
export async function ingatKategori(catatan: string | null, kategoriId: number): Promise<void> {
  const term = kunciIngatan(catatan ?? "");
  if (!term) return;
  await db().from("fin_learned").upsert({ term, category_id: kategoriId, updated_at: new Date().toISOString() });
}

// ---------- Rekening ----------

/** Atur saldo yang tampil jadi `target` dengan menggeser saldo awal (transaksi nggak diubah). */
export async function aturSaldo(akunId: number, target: number): Promise<boolean> {
  const akun = (await listAkun(true)).find((a) => a.id === akunId);
  if (!akun) return false;
  const txs = (await semuaTx()).filter((t) => t.akunId === akunId || t.keAkunId === akunId);
  const opening = openingUntukTarget({ id: akun.id, name: akun.name, kind: akun.kind, openingIdr: akun.openingIdr }, txs, target);
  must(await db().from("fin_accounts").update({ opening_idr: Math.round(opening) }).eq("id", akunId).select("id"));
  return true;
}

export async function tambahAkun(name: string, kind: Akun["kind"]): Promise<{ ok: true } | { ok: false; error: string }> {
  const nama = name.trim().slice(0, 30);
  if (!nama) return { ok: false, error: "Give the account a name" };
  const alias = nama.toLowerCase();
  const { error } = await db().from("fin_accounts").insert({ name: nama, kind, aliases: [alias], sort: 99 });
  if (error) return { ok: false, error: error.code === "23505" ? "That account already exists" : "Couldn’t add the account" };
  return { ok: true };
}

export async function aturFungsiAkun(id: number, fungsi: Fungsi): Promise<void> {
  must(await db().from("fin_accounts").update({ purpose: fungsi }).eq("id", id).select("id"));
}

/** Tanggal jatuh tempo tiap paylater (1-31), dari SQL 020. Kosong kalau belum diatur atau 020 belum dijalankan. */
export async function ambilJatuhTempo(): Promise<Map<number, number | null>> {
  const { data, error } = await db().from("fin_accounts").select("id,due_day");
  if (error || !data) return new Map();
  return new Map((data as { id: number; due_day: number | null }[]).map((r) => [r.id, r.due_day]));
}

export async function aturJatuhTempo(id: number, hari: number | null): Promise<void> {
  must(await db().from("fin_accounts").update({ due_day: hari }).eq("id", id).select("id"));
}

// ---------- Cicilan paylater (SQL 021) ----------

type CicilanRow = { id: number; account_id: number; tx_id: number | null; note: string; total_idr: number; months: number; first_due: string; created_on: string };
const toCicilan = (r: CicilanRow): RencanaCicilan => ({
  id: r.id, akunId: r.account_id, txId: r.tx_id, catatan: r.note ?? "", total: Number(r.total_idr), bulan: r.months, jatuhTempoPertama: r.first_due, dibuat: r.created_on,
});

/** Semua rencana cicilan. Kosong kalau SQL 021 belum dijalankan. */
export async function listCicilan(): Promise<RencanaCicilan[]> {
  const { data, error } = await db().from("fin_installments").select("id,account_id,tx_id,note,total_idr,months,first_due,created_on").order("id");
  if (error || !data) return [];
  return (data as CicilanRow[]).map(toCicilan);
}

export async function cicilanSiap(): Promise<boolean> {
  return !(await db().from("fin_installments").select("id").limit(1)).error;
}

/** Cicilkan sebuah belanja paylater (bulan 1 = bayar penuh, rencana dihapus). */
export async function aturCicilanTx(txId: number, akunId: number, bulan: number, jatuhTempoPertama: string, catatan: string): Promise<void> {
  must(await db().from("fin_installments").delete().eq("tx_id", txId).select("id"));
  if (bulan <= 1) return;
  must(await db().from("fin_installments").insert({ account_id: akunId, tx_id: txId, note: catatan.slice(0, 60), months: bulan, first_due: jatuhTempoPertama }).select("id"));
}

/** Cicilan lama yang diinput manual: sisa yang belum dibayar, dibagi rata ke N bulan mulai jatuh tempo pertama. */
export async function tambahCicilanLama(akunId: number, catatan: string, sisaTotal: number, bulan: number, jatuhTempoPertama: string, dibuat: string): Promise<void> {
  must(await db().from("fin_installments").insert({ account_id: akunId, tx_id: null, note: catatan.slice(0, 60), total_idr: sisaTotal, months: bulan, first_due: jatuhTempoPertama, created_on: dibuat }).select("id"));
}

export async function hapusCicilan(id: number): Promise<void> {
  must(await db().from("fin_installments").delete().eq("id", id).select("id"));
}

export async function nonaktifkanAkun(id: number): Promise<void> {
  must(await db().from("fin_accounts").update({ is_active: false, is_default: false }).eq("id", id).select("id"));
}

export async function jadikanUtama(id: number): Promise<void> {
  must(await db().from("fin_accounts").update({ is_default: false }).neq("id", id).select("id"));
  must(await db().from("fin_accounts").update({ is_default: true }).eq("id", id).select("id"));
}

// ---------- Budget ----------

/** Semua baris budget (kecil: paling banyak sekitar 7 pos × jumlah bulan). Kosong kalau SQL 018 belum dijalankan. */
export async function listBudgetRows(): Promise<BudgetRow[]> {
  const { data, error } = await db().from("fin_budgets").select("month,category_id,amount_idr");
  if (error || !data) return [];
  return (data as { month: string; category_id: number; amount_idr: number }[]).map((r) => ({ bulan: r.month, kategoriId: r.category_id, jumlah: Number(r.amount_idr) }));
}

/** Atur budget satu pos mulai bulan ini (terbawa ke bulan-bulan berikutnya). jumlah 0 / null = tanpa budget. */
export async function aturBudgetBulan(bulan: string, kategoriId: number, jumlah: number | null): Promise<void> {
  must(await db().from("fin_budgets").upsert({ month: bulan, category_id: kategoriId, amount_idr: Math.max(0, Math.round(jumlah ?? 0)), updated_at: new Date().toISOString() }).select("month"));
}

// ---------- Pos (kategori) buatan sendiri ----------

/** Pos pengeluaran baru, mis. "Self grooming" dengan kata kunci "haircut, pomade, barber". */
export async function tambahKategori(i: { name: string; icon?: string; keywords: string[]; tetap: boolean; mingguan: boolean }): Promise<{ ok: true; id: number } | { ok: false; error: string }> {
  const nama = i.name.trim().slice(0, 30);
  if (!nama) return { ok: false, error: "Give the category a name" };
  const kata = [...new Set([...i.keywords, nama].map((k) => k.toLowerCase().replace(/\s+/g, " ").trim()).filter((k) => k.length >= 2 && k.length <= 30))].slice(0, 30);
  const semua = await listKategori(true);
  const urut = Math.max(0, ...semua.filter((c) => c.kind === "expense").map((c) => c.sort)) + 1;
  const { data, error } = await db()
    .from("fin_categories")
    .insert({ name: nama, kind: "expense", icon: i.icon?.trim().slice(0, 4) || "📌", keywords: kata, is_fixed: i.tetap, is_weekly: i.mingguan && !i.tetap, hint: kata.slice(0, 8).join(", "), sort: urut })
    .select("id")
    .single();
  if (error) return { ok: false, error: error.code === "23505" ? "A category with that name already exists" : "Couldn’t add the category" };
  return { ok: true, id: (data as { id: number }).id };
}

/** Sumber pemasukan baru (mis. "Course sales"); kalau namanya sudah ada, pakai yang itu. */
export async function tambahSumberPemasukan(nama: string): Promise<{ ok: true; id: number } | { ok: false; error: string }> {
  const n = nama.trim().replace(/\s+/g, " ").slice(0, 30);
  if (!n) return { ok: false, error: "Give the income source a name" };
  const semua = await listKategori(true);
  const ada = semua.find((c) => c.kind === "income" && c.name.toLowerCase() === n.toLowerCase());
  if (ada) return { ok: true, id: ada.id };
  const urut = Math.max(0, ...semua.filter((c) => c.kind === "income").map((c) => c.sort)) + 1;
  const { data, error } = await db()
    .from("fin_categories")
    .insert({ name: n, kind: "income", icon: "💵", keywords: [n.toLowerCase()], is_fixed: false, is_weekly: false, hint: n.toLowerCase(), sort: urut })
    .select("id")
    .single();
  if (error) return { ok: false, error: "Couldn’t add the income source" };
  return { ok: true, id: (data as { id: number }).id };
}

/**
 * Ganti nama kategori/pos. Riwayat transaksi ikut memakai nama baru (terhubung lewat id). Nama lama tetap
 * dikenali bot sebagai kata kunci, dan nama baru ditambahkan sebagai kata kunci.
 */
export async function ubahNamaKategori(id: number, namaBaru: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const nama = namaBaru.trim().replace(/\s+/g, " ").slice(0, 30);
  if (!nama) return { ok: false, error: "Give the category a name" };
  const { data, error: errBaca } = await db().from("fin_categories").select("keywords").eq("id", id).maybeSingle();
  if (errBaca || !data) return { ok: false, error: "Category not found" };
  const kata = [...new Set([...((data as { keywords: string[] }).keywords ?? []), nama.toLowerCase()])].filter((k) => k.length >= 2 && k.length <= 30).slice(0, 30);
  const { error } = await db().from("fin_categories").update({ name: nama, keywords: kata }).eq("id", id);
  if (error) return { ok: false, error: error.code === "23505" ? "A category with that name already exists" : "Couldn’t rename the category" };
  return { ok: true };
}

/** Sembunyikan pos yang belum pernah dipakai (yang sudah punya transaksi dibiarkan supaya riwayat tetap rapi). */
export async function sembunyikanKategori(id: number): Promise<{ ok: true } | { ok: false; error: string }> {
  const { count } = await db().from("fin_transactions").select("id", { count: "exact", head: true }).eq("category_id", id);
  if ((count ?? 0) > 0) return { ok: false, error: "This category already has entries, so it can’t be hidden" };
  must(await db().from("fin_categories").update({ is_active: false }).eq("id", id).select("id"));
  return { ok: true };
}

// ---------- Stok cash ----------

/** Target uang cash yang dipegang tiap bulan (null = belum diatur / SQL 019 belum dijalankan). */
export async function ambilKasFloat(): Promise<number | null> {
  const { data, error } = await db().from("fin_settings").select("cash_float_idr").eq("id", 1).maybeSingle();
  if (error || !data) return null;
  const v = (data as { cash_float_idr: number | null }).cash_float_idr;
  return v == null ? null : Number(v);
}

export async function aturKasFloat(jumlah: number | null): Promise<void> {
  must(await db().from("fin_settings").upsert({ id: 1, cash_float_idr: jumlah == null ? null : Math.round(jumlah), updated_at: new Date().toISOString() }).select("id"));
}

// ---------- Pengaturan siklus bulan + gaji (SQL 022) ----------

export type Pengaturan = {
  /** tanggal mulai siklus bulan budget (1 = bulan kalender, 25 = tanggal gajian) */
  mulaiSiklus: number;
  /** gaji bulanan yang diharapkan, dipakai merencanakan budget sebelum gaji masuk */
  gajiBulanan: number | null;
  mulaiPencatatan: string | null;
};

export async function ambilPengaturan(): Promise<Pengaturan> {
  const baru = await db().from("fin_settings").select("tracking_start,cycle_start_day,monthly_income_idr").eq("id", 1).maybeSingle();
  if (!baru.error && baru.data) {
    const r = baru.data as { tracking_start: string | null; cycle_start_day: number | null; monthly_income_idr: number | null };
    return { mulaiSiklus: r.cycle_start_day ?? 1, gajiBulanan: r.monthly_income_idr == null ? null : Number(r.monthly_income_idr), mulaiPencatatan: r.tracking_start };
  }
  // SQL 022 belum dijalankan: bulan kalender biasa
  return { mulaiSiklus: 1, gajiBulanan: null, mulaiPencatatan: await ambilMulai() };
}

export async function aturMulaiSiklus(hari: number): Promise<void> {
  must(await db().from("fin_settings").upsert({ id: 1, cycle_start_day: hari, updated_at: new Date().toISOString() }).select("id"));
}

export async function aturGajiBulanan(jumlah: number | null): Promise<void> {
  must(await db().from("fin_settings").upsert({ id: 1, monthly_income_idr: jumlah == null ? null : Math.round(jumlah), updated_at: new Date().toISOString() }).select("id"));
}

// ---------- Ringkasan AI ----------

export type RingkasanUang = { kind: "week" | "month"; period: string; teks: string; aiWritten: boolean; dibuat: string };

export async function bacaRingkasanUang(kind: "week" | "month", period: string): Promise<RingkasanUang | null> {
  const { data, error } = await db().from("fin_summaries").select("kind,period,content,ai_written,created_at").eq("kind", kind).eq("period", period).maybeSingle();
  if (error || !data) return null;
  const r = data as { kind: "week" | "month"; period: string; content: string; ai_written: boolean; created_at: string };
  return { kind: r.kind, period: r.period, teks: r.content, aiWritten: r.ai_written, dibuat: r.created_at };
}

export async function simpanRingkasanUang(kind: "week" | "month", period: string, teks: string, aiWritten: boolean, raw: unknown): Promise<void> {
  must(await db().from("fin_summaries").upsert({ kind, period, content: teks, ai_written: aiWritten, raw, created_at: new Date().toISOString() }).select("kind"));
}

// ---------- Goals ----------

type GoalRow = { id: number; name: string; icon: string; target_idr: number; deadline: string | null; priority: number; is_done: boolean; account_id: number | null; monthly_idr?: number | null };
const toGoal = (r: GoalRow): Goal => ({ id: r.id, name: r.name, icon: r.icon, targetIdr: Number(r.target_idr), deadline: r.deadline, priority: r.priority, isDone: r.is_done, akunId: r.account_id, bulanan: r.monthly_idr == null ? null : Number(r.monthly_idr) });

export async function listGoals(): Promise<Goal[]> {
  const baca = (kolom: string) => db().from("fin_goals").select(kolom).order("is_done").order("priority").order("id");
  // monthly_idr dari SQL 023; sebelum dijalankan, pakai kolom lama saja
  let hasil = await baca("id,name,icon,target_idr,deadline,priority,is_done,account_id,monthly_idr");
  if (hasil.error) hasil = await baca("id,name,icon,target_idr,deadline,priority,is_done,account_id");
  if (hasil.error || !hasil.data) return [];
  return (hasil.data as unknown as GoalRow[]).map(toGoal);
}

// Jatah goal per siklus bulan (SQL 027): dibagi dari sisa setelah budget, boleh beda tiap bulan.

export type JatahGoal = { bulan: string; goalId: number; jumlah: number };

/** `siap: false` = SQL 027 belum dijalankan. */
export async function listJatahGoal(): Promise<{ siap: boolean; rows: JatahGoal[] }> {
  const { data, error } = await db().from("fin_goal_plans").select("month,goal_id,amount_idr").limit(5000);
  if (error || !data) return { siap: false, rows: [] };
  return { siap: true, rows: (data as { month: string; goal_id: number; amount_idr: number }[]).map((r) => ({ bulan: r.month, goalId: r.goal_id, jumlah: Number(r.amount_idr) })) };
}

/** Simpan jatah satu bulan: jumlah null atau 0 menghapus jatah goal itu. */
export async function simpanJatahGoal(bulan: string, isi: { goalId: number; jumlah: number | null }[]): Promise<void> {
  const simpan = isi.filter((i) => i.jumlah != null && i.jumlah > 0);
  const hapus = isi.filter((i) => i.jumlah == null || i.jumlah <= 0).map((i) => i.goalId);
  if (simpan.length > 0) {
    must(await db().from("fin_goal_plans").upsert(simpan.map((i) => ({ month: bulan, goal_id: i.goalId, amount_idr: Math.round(i.jumlah!), updated_at: new Date().toISOString() })), { onConflict: "month,goal_id" }).select("month"));
  }
  if (hapus.length > 0) must(await db().from("fin_goal_plans").delete().eq("month", bulan).in("goal_id", hapus).select("month"));
}

export async function listEntri(): Promise<GoalEntry[]> {
  const { data, error } = await db().from("fin_goal_entries").select("id,goal_id,amount_idr,entry_date,note").order("entry_date", { ascending: false }).order("id", { ascending: false }).limit(2000);
  if (error || !data) return [];
  return (data as { id: number; goal_id: number; amount_idr: number; entry_date: string; note: string | null }[]).map((r) => ({
    id: r.id, goalId: r.goal_id, jumlah: Number(r.amount_idr), tanggal: r.entry_date, catatan: r.note,
  }));
}

/** Goal + berapa yang sudah terkumpul (jumlah semua setoran). */
export async function goalDenganTerkumpul(): Promise<(Goal & GoalHitung)[]> {
  const [goals, entri] = await Promise.all([listGoals(), listEntri()]);
  const total = new Map<number, number>();
  for (const e of entri) total.set(e.goalId, (total.get(e.goalId) ?? 0) + e.jumlah);
  return goals.map((g) => ({ ...g, terkumpul: total.get(g.id) ?? 0 }));
}

export async function buatGoal(g: { name: string; icon?: string; targetIdr: number; deadline: string | null; akunId?: number | null; bulanan?: number | null }): Promise<void> {
  const urut = (await listGoals()).length;
  const row: Record<string, unknown> = { name: g.name.trim().slice(0, 40), icon: g.icon?.trim().slice(0, 4) || "🎯", target_idr: Math.round(g.targetIdr), deadline: g.deadline, priority: urut, account_id: g.akunId ?? null };
  if (g.bulanan != null) row.monthly_idr = Math.round(g.bulanan);
  must(await db().from("fin_goals").insert(row).select("id"));
}

export async function ubahGoal(id: number, patch: { name?: string; icon?: string; targetIdr?: number; deadline?: string | null; isDone?: boolean; akunId?: number | null; bulanan?: number | null }): Promise<void> {
  const set: Record<string, unknown> = {};
  if (patch.name !== undefined) set.name = patch.name.trim().slice(0, 40);
  if (patch.icon !== undefined) set.icon = patch.icon.trim().slice(0, 4) || "🎯";
  if (patch.targetIdr !== undefined) set.target_idr = Math.round(patch.targetIdr);
  if (patch.deadline !== undefined) set.deadline = patch.deadline;
  if (patch.isDone !== undefined) set.is_done = patch.isDone;
  if (patch.akunId !== undefined) set.account_id = patch.akunId;
  if (patch.bulanan !== undefined) set.monthly_idr = patch.bulanan == null ? null : Math.round(patch.bulanan);
  if (Object.keys(set).length === 0) return;
  must(await db().from("fin_goals").update(set).eq("id", id).select("id"));
}

export async function hapusGoal(id: number): Promise<void> {
  must(await db().from("fin_goals").delete().eq("id", id).select("id"));
}

export async function tambahSetoran(goalId: number, jumlah: number, tanggal: string, catatan?: string | null): Promise<void> {
  must(
    await db()
      .from("fin_goal_entries")
      .insert({ goal_id: goalId, amount_idr: Math.round(jumlah), entry_date: tanggal, note: catatan?.trim() ? catatan.trim().slice(0, 80) : null })
      .select("id"),
  );
}

/**
 * Sisihkan uang untuk goal. Kalau goal punya rekening simpanan yang beda dari rekening default, uangnya sekalian
 * dipindah (transfer) default -> rekening goal. Tanpa rekening, hanya dicatat.
 * Ambil (terpakai) dari goal = pengeluaran dari rekening goal itu (saldonya berkurang, TIDAK dikembalikan ke rekening lain).
 * Tanpa rekening, ambil hanya melepas jatah goal-nya.
 */
export async function setorKeGoal(goalId: number, jumlah: number, tanggal: string, ambil: boolean, kategoriId: number | null = null): Promise<{ dari: string; ke: string | null } | null> {
  const [goals, akun] = await Promise.all([listGoals(), listAkun()]);
  const g = goals.find((x) => x.id === goalId);
  if (!g) throw new Error("Goal not found");
  const utama = akun.find((a) => a.isDefault && a.kind !== "paylater");
  const simpan = akun.find((a) => a.id === g.akunId && a.kind !== "paylater");
  let hasil: { dari: string; ke: string | null } | null = null;
  if (ambil) {
    if (simpan) {
      await buatTx({ tanggal, jenis: "expense", jumlah, akunId: simpan.id, kategoriId, catatan: `Used from ${g.name}`, sumber: "web" });
      hasil = { dari: simpan.name, ke: null };
    }
  } else if (utama && simpan && utama.id !== simpan.id) {
    await buatTx({ tanggal, jenis: "transfer", jumlah, akunId: utama.id, keAkunId: simpan.id, catatan: `Set aside for ${g.name}`, sumber: "web" });
    hasil = { dari: utama.name, ke: simpan.name };
  }
  await tambahSetoran(goalId, ambil ? -jumlah : jumlah, tanggal, ambil ? "used" : null);
  return hasil;
}

export async function hapusSetoran(id: number): Promise<void> {
  must(await db().from("fin_goal_entries").delete().eq("id", id).select("id"));
}

/** Cari goal dari kata yang diketik ("macbook", "darurat", "emergency"). */
export function cariGoal(goals: Goal[], kata: string): Goal | null {
  const q = kata.toLowerCase().trim();
  if (!q) return null;
  const aktif = goals.filter((g) => !g.isDone);
  const pakai = aktif.length ? aktif : goals;
  return pakai.find((g) => g.name.toLowerCase() === q) ?? pakai.find((g) => g.name.toLowerCase().includes(q) || q.includes(g.name.toLowerCase())) ?? null;
}

/** Hapus foto struk dari penyimpanan (dibatalkan sebelum disimpan). Gagal diam-diam. */
export async function hapusFotoUang(path: string): Promise<void> {
  if (!/^\d{4}\/\d{2}\/[0-9a-f-]+\.(jpg|png|webp)$/.test(path)) return;
  await db().storage.from(BUCKET).remove([path]);
}

/**
 * Pindah uang antar rekening (transfer). Kalau goalId diisi, jumlah yang sama sekaligus dicatat sebagai
 * uang yang disisihkan buat goal itu (jadi "pindah ke rekening tabungan" dan "sisihkan buat MacBook" satu langkah).
 */
export async function pindahUang(input: { tanggal: string; dari: number; ke: number; jumlah: number; goalId?: number | null; catatan?: string | null }): Promise<Tx> {
  const tx = await buatTx({ tanggal: input.tanggal, jenis: "transfer", jumlah: input.jumlah, akunId: input.dari, keAkunId: input.ke, catatan: input.catatan, sumber: "web" });
  if (input.goalId) await tambahSetoran(input.goalId, input.jumlah, input.tanggal, input.catatan ?? "moved to savings");
  return tx;
}
