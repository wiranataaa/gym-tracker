"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth.ts";
import {
  aturBudgetBulan, aturSaldo, buatGoal, buatTx, hapusGoal, hapusSetoran, hapusTx, ingatanKategori, ingatKategori, jadikanUtama, listAkun,
  listKategori, nonaktifkanAkun, tambahAkun, tambahSetoran, setorKeGoal, ubahGoal, ubahTx, getTx, aturJatuhTempo, tambahSumberPemasukan, aturGajiBulanan, ambilJatuhTempo, tambahCicilanLama, hapusCicilan, aturMulai, pindahUang, tambahKategori, sembunyikanKategori, ubahNamaKategori, listGoals, simpanJatahGoal, aturKasFloat, type Akun,
} from "@/lib/finance/db.ts";
import { bacaMetode } from "@/lib/finance/metode.ts";
import { parsePesan } from "@/lib/finance/parse.ts";
import { pasangCicilan } from "@/lib/finance/cicilan.ts";
import { jatuhTempoBerikut } from "@/lib/finance/tagihan.ts";
import { bacaRp, fmtRp } from "@/lib/finance/uang.ts";
import { buatRingkasanUang } from "@/lib/ai/ringkasUang.ts";
import { geserBulan } from "@/lib/finance/hitung.ts";
import { ambilKeadaan, bulanBerjalan } from "@/lib/finance/keadaan.ts";
import { addDays, todayWIB } from "@/lib/time.ts";
import { POLA_GAJI } from "@/lib/finance/alokasi.ts";

type Result = { ok: true; pesan?: string } | { ok: false; error: string };

const refresh = () => {
  for (const p of ["/uang", "/uang/harian", "/uang/income", "/uang/budget", "/uang/goals", "/uang/rekening"]) revalidatePath(p);
};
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
  const tx = await buatTx({ tanggal: r.tanggal, jenis: r.jenis, jumlah: r.jumlah, akunId: r.akunId!, keAkunId: r.keAkunId, kategoriId: r.kategoriId, catatan: r.catatan, metode: r.metode, sumber: "web" });
  const gagal = r.jenis === "expense" && r.tenor && r.tenor > 1 ? await pasangCicilan(tx, r.tenor) : null;
  refresh();
  if (gagal) return { ok: false, error: `${fmtRp(r.jumlah)} saved, but not as installments. ${gagal}` };
  return { ok: true, pesan: `${fmtRp(r.jumlah)} saved${r.tenor && r.tenor > 1 ? ` over ${r.tenor} months` : ""}` };
}

/** Catat belanja dari form (tanpa struk): sumber dana dan kategori dipilih sendiri. */
export async function catatBelanjaApp(input: { jumlah: string; catatan: string; akunId: number; kategoriId: number; tanggal: string; tenor: number }): Promise<Result> {
  await requireOwner();
  const jumlah = bacaRp(input.jumlah ?? "");
  if (jumlah == null) return { ok: false, error: "Type the amount like 300rb or 300.000" };
  if (!validId(input.akunId) || !validId(input.kategoriId)) return { ok: false, error: "Choose a category and what you paid with" };
  if (!tanggalOk(input.tanggal) || input.tanggal > todayWIB()) return { ok: false, error: "Pick today or an earlier date" };
  const [akun, kategori] = await Promise.all([listAkun(), listKategori()]);
  const sumber = akun.find((x) => x.id === input.akunId);
  if (!sumber) return { ok: false, error: "That account no longer exists" };
  if (!kategori.some((c) => c.id === input.kategoriId && c.kind === "expense")) return { ok: false, error: "That category no longer exists" };
  const tenor = sumber.kind === "paylater" && Number.isInteger(input.tenor) && input.tenor > 1 && input.tenor <= 36 ? input.tenor : 1;
  const catatan = (input.catatan ?? "").trim().slice(0, 80) || null;
  const tx = await buatTx({ tanggal: input.tanggal, jenis: "expense", jumlah, akunId: sumber.id, keAkunId: null, kategoriId: input.kategoriId, catatan, metode: sumber.kind === "cash" ? "cash" : null, sumber: "web" });
  const gagal = tenor > 1 ? await pasangCicilan(tx, tenor) : null;
  await ingatKategori(catatan, input.kategoriId);
  refresh();
  if (gagal) return { ok: false, error: `${fmtRp(jumlah)} saved, but not as installments. ${gagal}` };
  return { ok: true, pesan: `${fmtRp(jumlah)} saved, paid with ${sumber.name}${tenor > 1 ? `, over ${tenor} months` : ""}.` };
}

export async function ubahTxApp(id: number, patch: { kategoriId?: number | null; akunId?: number; metode?: string | null; cicilan?: number }): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid data" };
  const tx = await getTx(id);
  if (!tx) return { ok: false, error: "That entry no longer exists" };
  if (patch.akunId !== undefined && !validId(patch.akunId)) return { ok: false, error: "Invalid account" };
  const metode = patch.metode === undefined ? undefined : patch.metode === null || patch.metode === "" ? null : bacaMetode(patch.metode);
  if (metode === null && patch.metode) return { ok: false, error: "Invalid payment method" };
  // Bayar cash = uangnya keluar dari dompet cash (kalau ada dan akunnya nggak dipilih sendiri)
  let akunId = patch.akunId;
  if (metode === "cash" && akunId === undefined && tx.jenis !== "transfer") {
    const dompet = (await listAkun()).find((a) => a.kind === "cash");
    if (dompet && tx.akunId !== dompet.id) akunId = dompet.id;
  }
  if (patch.cicilan !== undefined) {
    if (!Number.isInteger(patch.cicilan) || patch.cicilan < 1 || patch.cicilan > 36) return { ok: false, error: "Pick 1 to 36 months" };
    const akun = (await listAkun()).find((a) => a.id === (akunId ?? tx.akunId));
    if (tx.jenis !== "expense" || akun?.kind !== "paylater") return { ok: false, error: "Installments only work on paylater purchases" };
    const gagal = await pasangCicilan({ ...tx, akunId: akunId ?? tx.akunId }, patch.cicilan);
    if (gagal) return { ok: false, error: gagal };
  }
  await ubahTx(id, { akunId, kategoriId: patch.kategoriId, metode });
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

/** Atur budget satu pos mulai bulan itu (terbawa ke bulan-bulan berikutnya). Kosong / 0 = tanpa budget. */
export async function aturBudgetBulanApp(bulan: string, kategoriId: number, teks: string): Promise<Result> {
  await requireOwner();
  if (!validId(kategoriId)) return { ok: false, error: "Invalid category" };
  const maks = geserBulan((await bulanBerjalan(todayWIB())).bulan, 1);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(bulan) || bulan > maks) return { ok: false, error: "Invalid month" };
  const kat = (await listKategori()).find((c) => c.id === kategoriId && c.kind === "expense");
  if (!kat) return { ok: false, error: "Category not found" };
  const t = (teks ?? "").trim();
  if (t === "" || t === "0") {
    await aturBudgetBulan(bulan, kategoriId, 0);
  } else {
    const n = bacaRp(t);
    if (n == null) return { ok: false, error: "Type an amount like 2.000.000 or 2jt" };
    await aturBudgetBulan(bulan, kategoriId, n);
  }
  refresh();
  return { ok: true };
}

export type RingkasanHasil = { ok: true; teks: string; pakaiAi: boolean; dibuat: string } | { ok: false; error: string };

/** Buat (atau perbarui) ringkasan AI. Kode menghitung semua angkanya; AI cuma menulis. */
export async function buatRingkasanUangApp(kind: "week" | "month", period: string): Promise<RingkasanHasil> {
  await requireOwner();
  if (kind !== "week" && kind !== "month") return { ok: false, error: "Invalid period" };
  const r = await buatRingkasanUang(kind, String(period ?? ""), todayWIB());
  if (r.ok) refresh();
  return r;
}

/** Bagi sisa bulan itu ke goal-goal (rencana; uang belum dipindahkan). Kosong / 0 = tanpa jatah. */
export async function simpanJatahGoalApp(bulan: string, isi: { goalId: number; teks: string }[]): Promise<Result> {
  await requireOwner();
  const maks = geserBulan((await bulanBerjalan(todayWIB())).bulan, 1);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(bulan) || bulan > maks) return { ok: false, error: "Invalid month" };
  if (!Array.isArray(isi) || isi.length > 50) return { ok: false, error: "Invalid data" };
  const aktif = new Set((await listGoals()).filter((g) => !g.isDone).map((g) => g.id));
  const rapi: { goalId: number; jumlah: number | null }[] = [];
  for (const i of isi) {
    if (!aktif.has(i.goalId)) return { ok: false, error: "That goal no longer exists" };
    const t = (i.teks ?? "").trim();
    const n = t === "" || t === "0" ? null : bacaRp(t);
    if (t !== "" && t !== "0" && n == null) return { ok: false, error: "Type amounts like 500.000 or 500rb" };
    rapi.push({ goalId: i.goalId, jumlah: n });
  }
  try {
    await simpanJatahGoal(bulan, rapi);
  } catch {
    return { ok: false, error: "Couldn’t save. Run supabase/027_money_jatah_goal.sql in Supabase first" };
  }
  refresh();
  return { ok: true, pesan: "Saved" };
}

export async function buatGoalApp(input: { name: string; icon: string; target: string; deadline: string; akunId: number | null }): Promise<Result> {
  await requireOwner();
  const name = (input.name ?? "").trim();
  if (!name) return { ok: false, error: "Give the goal a name" };
  const target = bacaRp(input.target ?? "");
  if (target == null) return { ok: false, error: "Type the target like 25.000.000 or 25jt" };
  const deadline = input.deadline ? input.deadline : null;
  if (deadline && !tanggalOk(deadline)) return { ok: false, error: "Invalid deadline" };
  if (input.akunId != null && !validId(input.akunId)) return { ok: false, error: "Invalid account" };
  try {
    await buatGoal({ name, icon: input.icon, targetIdr: target, deadline, akunId: input.akunId });
  } catch {
    return { ok: false, error: "Couldn’t save the goal" };
  }
  refresh();
  return { ok: true };
}

export async function ubahGoalApp(id: number, input: { name: string; icon: string; target: string; deadline: string; isDone: boolean; akunId: number | null }): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid goal" };
  const name = (input.name ?? "").trim();
  const target = bacaRp(input.target ?? "");
  if (!name || target == null) return { ok: false, error: "Check the name and target" };
  if (input.deadline && !tanggalOk(input.deadline)) return { ok: false, error: "Invalid deadline" };
  try {
    await ubahGoal(id, { name, icon: input.icon, targetIdr: target, deadline: input.deadline || null, isDone: input.isDone, akunId: input.akunId != null && validId(input.akunId) ? input.akunId : null });
  } catch {
    return { ok: false, error: "Couldn’t save the goal" };
  }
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

export async function setoranApp(goalId: number, teks: string, ambil: boolean, kategoriId: number | null = null): Promise<Result> {
  await requireOwner();
  if (!validId(goalId)) return { ok: false, error: "Invalid goal" };
  const n = bacaRp(teks ?? "");
  if (n == null) return { ok: false, error: "Type an amount like 500.000 or 500rb" };
  let pindah: { dari: string; ke: string | null } | null = null;
  try {
    if (kategoriId != null && !validId(kategoriId)) return { ok: false, error: "Invalid category" };
    pindah = await setorKeGoal(goalId, n, todayWIB(), ambil, ambil ? kategoriId : null);
  } catch {
    return { ok: false, error: "Goal not found" };
  }
  refresh();
  return { ok: true, pesan: pindah ? (ambil ? `Used ${fmtRp(n)}: ${pindah.dari} is down by that amount (recorded as spending)` : `Moved ${fmtRp(n)} from ${pindah.dari} to ${pindah.ke}`) : ambil ? "Taken out of the goal" : "Set aside" };
}

export async function hapusSetoranApp(id: number): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid entry" };
  await hapusSetoran(id);
  refresh();
  return { ok: true };
}

/** Pindah uang antar rekening; kalau goalId diisi, sekalian dicatat sebagai uang yang disisihkan buat goal itu. */
export async function pindahUangApp(input: { dari: number; ke: number; jumlah: string; goalId: number | null }): Promise<Result> {
  await requireOwner();
  if (!validId(input.dari) || !validId(input.ke)) return { ok: false, error: "Pick both accounts" };
  if (input.dari === input.ke) return { ok: false, error: "From and to are the same account" };
  const n = bacaRp(input.jumlah ?? "");
  if (n == null) return { ok: false, error: "Type an amount like 1.000.000 or 1jt" };
  if (input.goalId != null && !validId(input.goalId)) return { ok: false, error: "Invalid goal" };
  const akun = await listAkun();
  if (!akun.some((a) => a.id === input.dari) || !akun.some((a) => a.id === input.ke)) return { ok: false, error: "Account not found" };
  await pindahUang({ tanggal: todayWIB(), dari: input.dari, ke: input.ke, jumlah: n, goalId: input.goalId });
  refresh();
  return { ok: true, pesan: `Moved ${fmtRp(n)}${input.goalId ? " and set it aside for the goal" : ""}` };
}

export async function aturMulaiApp(tanggal: string): Promise<Result> {
  await requireOwner();
  if (tanggal && !tanggalOk(tanggal)) return { ok: false, error: "Invalid date" };
  await aturMulai(tanggal || null);
  refresh();
  return { ok: true };
}

export type TipePos = "fleksibel" | "tetap" | "mingguan";

/** Pos pengeluaran baru (mis. Self grooming) dengan kata kunci penebak dan, kalau diisi, budget bulan ini. */
export async function tambahPosApp(input: { name: string; icon: string; keywords: string; tipe: TipePos; budget: string; bulan: string }): Promise<Result> {
  await requireOwner();
  if (!["fleksibel", "tetap", "mingguan"].includes(input.tipe)) return { ok: false, error: "Invalid type" };
  const kata = (input.keywords ?? "").split(/[,\n]/).map((k) => k.trim()).filter(Boolean);
  const t = (input.budget ?? "").trim();
  const n = t === "" || t === "0" ? null : bacaRp(t);
  if (t !== "" && t !== "0" && n == null) return { ok: false, error: "Type the budget like 500.000 or 500rb" };
  const maks = geserBulan((await bulanBerjalan(todayWIB())).bulan, 1);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(input.bulan) || input.bulan > maks) return { ok: false, error: "Invalid month" };
  const r = await tambahKategori({ name: input.name ?? "", icon: input.icon ?? "", keywords: kata, tetap: input.tipe === "tetap", mingguan: input.tipe === "mingguan" });
  if (!r.ok) return r;
  if (n != null) await aturBudgetBulan(input.bulan, r.id, n);
  refresh();
  return { ok: true, pesan: "Category added" };
}

export async function ubahNamaPosApp(id: number, nama: string): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid category" };
  const n = (nama ?? "").trim();
  if (!n) return { ok: false, error: "Give the category a name" };
  if (n.length > 30) return { ok: false, error: "Name too long (30 characters max)" };
  const r = await ubahNamaKategori(id, n);
  if (!r.ok) return r;
  refresh();
  return { ok: true };
}

export async function sembunyikanPosApp(id: number): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid category" };
  const r = await sembunyikanKategori(id);
  if (!r.ok) return r;
  refresh();
  return { ok: true };
}

/** Stok cash yang mau dipegang tiap bulan (kosong = nggak diatur). */
export async function aturKasFloatApp(teks: string): Promise<Result> {
  await requireOwner();
  const t = (teks ?? "").trim();
  if (t === "" || t === "0") await aturKasFloat(null);
  else {
    const n = bacaRp(t);
    if (n == null) return { ok: false, error: "Type an amount like 300.000 or 300rb" };
    await aturKasFloat(n);
  }
  refresh();
  return { ok: true };
}

/** Tanggal jatuh tempo bulanan sebuah paylater (kosong = hapus). */
export async function aturJatuhTempoApp(akunId: number, teks: string): Promise<Result> {
  await requireOwner();
  if (!validId(akunId)) return { ok: false, error: "Invalid account" };
  const t = (teks ?? "").trim();
  let hari: number | null = null;
  if (t !== "") {
    hari = Number(t);
    if (!Number.isInteger(hari) || hari < 1 || hari > 31) return { ok: false, error: "Type a day of the month, 1 to 31" };
  }
  const akun = (await listAkun()).find((a) => a.id === akunId);
  if (!akun || akun.kind !== "paylater") return { ok: false, error: "That isn’t a paylater account" };
  await aturJatuhTempo(akunId, hari);
  refresh();
  return { ok: true };
}

/** Cicilan lama (mis. sisa 2jt yang dibayar 2 bulan lagi). Kalau belum masuk hutang di app, ikut ditambahkan ke hutang paylater itu. */
export async function tambahCicilanLamaApp(input: { akunId: number; catatan: string; sisa: string; bulan: number; jatuhTempoPertama: string; tambahKeHutang: boolean }): Promise<Result> {
  await requireOwner();
  if (!validId(input.akunId)) return { ok: false, error: "Invalid account" };
  const n = bacaRp(input.sisa ?? "");
  if (n == null) return { ok: false, error: "Type the amount still to pay, like 2jt" };
  if (!Number.isInteger(input.bulan) || input.bulan < 1 || input.bulan > 36) return { ok: false, error: "Months must be 1 to 36" };
  const today = todayWIB();
  if (!tanggalOk(input.jatuhTempoPertama) || input.jatuhTempoPertama < today) return { ok: false, error: "Pick the next due date (today or later)" };
  const akun = (await listAkun()).find((a) => a.id === input.akunId);
  if (!akun || akun.kind !== "paylater") return { ok: false, error: "That isn’t a paylater account" };
  try {
    await tambahCicilanLama(input.akunId, (input.catatan ?? "").trim() || "Installment", n, input.bulan, input.jatuhTempoPertama, today);
  } catch {
    return { ok: false, error: "Installments need one more setup step: run the 021_money_cicilan.sql file in Supabase" };
  }
  if (input.tambahKeHutang) {
    const saldo = (await ambilKeadaan(today)).saldo.find((s) => s.id === input.akunId)?.saldo ?? 0;
    await aturSaldo(input.akunId, saldo + n);
  }
  refresh();
  return { ok: true };
}

export async function hapusCicilanApp(id: number): Promise<Result> {
  await requireOwner();
  if (!validId(id)) return { ok: false, error: "Invalid data" };
  await hapusCicilan(id);
  refresh();
  return { ok: true };
}

/** Tanggal jatuh tempo berikutnya untuk mengisi form (kosong kalau tanggalnya belum diatur). */
export async function jatuhTempoBerikutApp(akunId: number): Promise<string | null> {
  await requireOwner();
  const hari = (await ambilJatuhTempo()).get(akunId);
  return hari ? jatuhTempoBerikut(hari, todayWIB()) : null;
}

/** Pemasukan (gaji, jualan, kerjaan sampingan) masuk ke satu rekening. Memindahkan ke rekening lain dilakukan di tab Accounts. Tanggal boleh sedikit ke depan, buat menyiapkan pencatatan sebelum gajian. */
export async function catatPemasukanApp(input: { jumlah: string; tanggal: string; akunId: number; sumberId: number | null; sumberBaru: string; catatan: string; jadikanGajiBulanan: boolean }): Promise<Result> {
  await requireOwner();
  const total = bacaRp(input.jumlah ?? "");
  if (total == null) return { ok: false, error: "Type the amount like 15jt" };
  const today = todayWIB();
  if (!tanggalOk(input.tanggal) || input.tanggal > addDays(today, 90) || input.tanggal < addDays(today, -400)) return { ok: false, error: "Check the date" };
  const [akun, kategori] = await Promise.all([listAkun(), listKategori()]);
  const tujuan = akun.find((a) => a.id === input.akunId && a.kind !== "paylater");
  if (!tujuan) return { ok: false, error: "Pick the account the money lands in" };

  let kat = input.sumberId != null ? (kategori.find((c) => c.id === input.sumberId && c.kind === "income") ?? null) : null;
  if ((input.sumberBaru ?? "").trim()) {
    const baru = await tambahSumberPemasukan(input.sumberBaru);
    if (!baru.ok) return { ok: false, error: baru.error };
    kat = { id: baru.id, name: input.sumberBaru.trim() } as (typeof kategori)[number];
  }
  if (!kat) return { ok: false, error: "Pick where the income came from (or add a new source)" };
  const catatan = (input.catatan ?? "").trim() || kat.name;
  await buatTx({ tanggal: input.tanggal, jenis: "income", jumlah: total, akunId: tujuan.id, kategoriId: kat.id, catatan, metode: "transfer", sumber: "web" });
  let ekstra = "";
  if (input.jadikanGajiBulanan && POLA_GAJI.test(kat.name)) {
    try {
      await aturGajiBulanan(total);
    } catch {
      ekstra = " (Couldn’t remember it as monthly income yet: run 022_money_siklus.sql.)";
    }
  }
  refresh();
  return { ok: true, pesan: `${kat.name} ${fmtRp(total)} logged${ekstra}` };
}
