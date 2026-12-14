import { bacaStruk, type ImageType } from "../ai/struk.ts";
import { ambilKasFloat, ambilMulai, ambilPengaturan, buatTx, listAkun, cariGoal, statusKeuangan, getTx, hapusTx, ingatanKategori, ingatKategori, aturBudgetBulan, budgetSiap, aturSaldo, semuaTx, tambahSetoran, ubahTx, type Tx } from "../finance/db.ts";
import { ambilKeadaan, bulanBerjalan, type Keadaan } from "../finance/keadaan.ts";
import { buatRingkasanUang } from "../ai/ringkasUang.ts";
import { awalMinggu, type PosBudget } from "../finance/budget.ts";
import { awalSiklus, bulanDari, geserBulan, progresGoal } from "../finance/hitung.ts";
import { IKON_FUNGSI, IKON_METODE, LABEL_FUNGSI, LABEL_METODE, METODE, bacaMetode } from "../finance/metode.ts";
import { akunDariTeks, parsePesan } from "../finance/parse.ts";
import { alokasiStruk, catatanGrup } from "../finance/split.ts";
import { siapkanDariStruk } from "../finance/struk.ts";
import { pasangCicilan } from "../finance/cicilan.ts";
import { HARI_PENGINGAT, pecahCicilan, tagihanTerdekat, type RingkasTagihan } from "../finance/tagihan.ts";
import { adaUang, cariUang, fmtRp, fmtRpRingkas } from "../finance/uang.ts";
import { uploadPhoto } from "../nutrition/db.ts";
import type { Button, Keyboard } from "../telegram.ts";
import { addDays, tglSingkat, todayWIB } from "../time.ts";
import type { Ctx } from "./handlers.ts";
import { APP_URL } from "./pagi.ts";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Foto dengan caption seperti ini (atau yang ada angka rupiahnya) dianggap struk/bukti bayar, bukan makanan. */
export const KATA_STRUK = /\b(struk|receipt|qris|bukti|nota|invoice|bayar|belanja|spent|expense|pengeluaran|uang|money|transfer)\b/i;

/** Pesan ini catatan uang? (ada jumlah rupiah) */
export const kelihatanUang = (text: string): boolean => adaUang(text);

/** SQL 016 belum dijalankan: kasih tahu jelas, bukan error umum. */
async function siap(ctx: Ctx): Promise<boolean> {
  const status = await statusKeuangan();
  if (status === "ok") return true;
  const file = status === "perlu016" ? "016_keuangan.sql" : "017_money_alur.sql";
  await ctx.send(`💰 Money needs one more setup step: run the ${file} file in Supabase (Claude Code will walk you through it).`);
  return false;
}

const IKON_JENIS = { expense: "💸", income: "💰", transfer: "🔁" } as const;

function namaKategori(id: number | null, k: Keadaan): string {
  const kat = id == null ? null : k.kategori.find((c) => c.id === id);
  return kat ? `${kat.icon} ${kat.name}` : "🧾 Uncategorized";
}
const namaAkun = (id: number | null, k: Keadaan) => k.akun.find((a) => a.id === id)?.name ?? "?";

function saldoTeks(id: number, k: Keadaan): string {
  const s = k.saldo.find((x) => x.id === id);
  if (!s) return "";
  return s.kind === "paylater" ? `owed ${fmtRp(Math.max(0, s.saldo))}` : `balance ${fmtRp(s.saldo)}`;
}

const tglLabel = (tanggal: string, today: string) => (tanggal === today ? "today" : tanggal === addDays(today, -1) ? "yesterday" : tglSingkat(tanggal));

const IKON_STATUS = { aman: "🟢", hampir: "🟡", lewat: "🔴" } as const;

/** Sisa budget satu pos, gaya hitungan kalori: berapa lagi yang boleh dipakai. */
export function teksPos(p: PosBudget): string[] {
  const kepala = `${p.icon} ${p.nama}`;
  if (p.tetap) {
    if (p.lunas) return [`✅ ${kepala}: paid in full (${fmtRp(p.terpakai)} of ${fmtRp(p.budget)})`];
    if (p.status === "lewat") return [`🔴 ${kepala}: ${fmtRp(p.terpakai)} of ${fmtRp(p.budget)} (over by ${fmtRp(-p.sisa)})`];
    return [`⏳ ${kepala}: ${fmtRp(p.sisa)} still to pay of ${fmtRp(p.budget)}`];
  }
  const baris =
    p.status === "lewat"
      ? `🔴 ${kepala}: over by ${fmtRp(-p.sisa)} (${fmtRp(p.terpakai)} of ${fmtRp(p.budget)})`
      : `${IKON_STATUS[p.status]} ${kepala}: ${fmtRp(p.sisa)} left of ${fmtRp(p.budget)}${p.perHari ? ` · about ${fmtRp(p.perHari)}/day` : ""}`;
  const out = [baris];
  if (p.cepat) out.push("    ⚠️ spending faster than the month allows");
  if (p.minggu) out.push(`    This week: ${p.minggu.sisa >= 0 ? `${fmtRp(p.minggu.sisa)} left of ${fmtRp(p.minggu.budget)}` : `over by ${fmtRp(-p.minggu.sisa)} (allowance ${fmtRp(p.minggu.budget)})`}`);
  return out;
}

function barisPosTx(tx: Tx, k: Keadaan): string[] {
  if (tx.jenis !== "expense" || tx.kategoriId == null) return [];
  const p = k.pos.find((x) => x.kategoriId === tx.kategoriId);
  return p ? teksPos(p) : [];
}

/** Teks + tombol untuk satu transaksi (draft atau tersimpan). */
async function tampilTx(tx: Tx, today: string, judul?: string): Promise<{ text: string; keyboard: Keyboard }> {
  const k = await ambilKeadaan(today, undefined, tx.tanggal);
  const draft = tx.status === "draft";
  const lines: string[] = [];
  const when = tglLabel(tx.tanggal, today);

  if (tx.jenis === "transfer") {
    lines.push(`${draft ? "🧾" : "🔁"} ${judul ?? "Moved"} ${fmtRp(tx.jumlah)} · ${namaAkun(tx.akunId, k)} → ${namaAkun(tx.keAkunId, k)} · ${when}`);
    lines.push(`${namaAkun(tx.akunId, k)}: ${saldoTeks(tx.akunId, k)}`);
    if (tx.keAkunId) lines.push(`${namaAkun(tx.keAkunId, k)}: ${saldoTeks(tx.keAkunId, k)}`);
  } else {
    const verb = tx.jenis === "income" ? "Income" : "Spent";
    const kat = namaKategori(tx.kategoriId, k);
    lines.push(`${draft ? "🧾" : IKON_JENIS[tx.jenis]} ${judul ?? (draft ? `${verb} (not saved yet)` : verb)} ${fmtRp(tx.jumlah)} · ${kat}`);
    const catatan = tx.catatan ? `${tx.catatan} · ` : "";
    const dompetCash = k.akun.find((x) => x.id === tx.akunId)?.kind === "cash";
    const cara = tx.metode && !(tx.metode === "cash" && dompetCash) ? ` via ${LABEL_METODE[tx.metode]}` : "";
    lines.push(`${catatan}${namaAkun(tx.akunId, k)}${cara} (${saldoTeks(tx.akunId, k)}) · ${when}`);
    const rencana = k.rencana.find((r) => r.txId === tx.id);
    if (rencana && rencana.bulan > 1) {
      const per = pecahCicilan(tx.jumlah, rencana.bulan)[0];
      lines.push(`📆 ${rencana.bulan} months · about ${fmtRp(per)}/month, first due ${tglSingkat(rencana.jatuhTempoPertama)}`);
    }
    if (!draft && tx.jenis === "expense") {
      const bulan = k.bulan;
      lines.push(`${k.siklus.berjalan ? "This month" : k.siklus.label}: spent ${fmtRp(bulan.keluar)}${bulan.masuk > 0 ? ` of ${fmtRp(bulan.masuk)} income` : ""}`);
      lines.push(...barisPosTx(tx, k));
    }
  }

  const aksi: Button[] = [];
  if (tx.jenis !== "transfer") aksi.push({ text: "🏷️ Category", data: `fn:c:${tx.id}` });
  if (tx.jenis !== "transfer") aksi.push({ text: "🏦 Account", data: `fn:a:${tx.id}` });
  if (tx.jenis !== "transfer") aksi.push({ text: "📱 How", data: `fn:m:${tx.id}` });
  aksi.push({ text: draft ? "🗑️ Discard" : "🗑️ Delete", data: `fn:d:${tx.id}` });
  const keyboard: Keyboard = [];
  if (draft) keyboard.push([{ text: "✅ Save", data: `fn:s:${tx.id}` }]);
  keyboard.push(aksi);
  if (tx.jenis === "expense" && k.akun.find((a) => a.id === tx.akunId)?.kind === "paylater") keyboard.push([{ text: "📆 Installments", data: `fn:ci:${tx.id}` }]);
  return { text: lines.join("\n"), keyboard };
}

async function kirimTx(ctx: Ctx, tx: Tx, today: string, judul?: string, ganti = false): Promise<void> {
  const { text, keyboard } = await tampilTx(tx, today, judul);
  if (ganti && ctx.edit) await ctx.edit(text, keyboard);
  else await ctx.send(text, keyboard);
}

// ---------- Catat dari teks ----------

export async function catatUangTeks(ctx: Ctx, text: string): Promise<void> {
  if (!(await siap(ctx))) return;
  const today = ctx.today ?? todayWIB();
  const [k, ingat] = await Promise.all([ambilKeadaan(today), ingatanKategori()]);
  const r = parsePesan(text, { akun: k.akun, kategori: k.kategori, ingat, today });
  if (!r.ok) {
    await ctx.send(`😅 ${r.alasan}\n\nExamples: warteg 25rb · bensin 30rb ocbc · +15jt gaji · tf 1jt bca ke ocbc · bayar gopay later 500rb · nabung macbook 1jt`);
    return;
  }

  if (r.jenis === "tabung") {
    const goal = cariGoal(k.goals, r.catatan);
    if (!goal) {
      if (k.goals.length === 0) return void (await ctx.send("No savings goals yet. Add one in the app: Money → Goals."));
      const rows: Keyboard = k.goals.filter((g) => !g.isDone).slice(0, 8).map((g) => [{ text: `${g.icon} ${g.name}`, data: `fn:t:${g.id}:${r.jumlah}` }]);
      return void (await ctx.send(`Which goal gets ${fmtRp(r.jumlah)}?`, rows));
    }
    return setorGoal(ctx, goal.id, r.jumlah, today);
  }

  const tx = await buatTx({
    tanggal: r.tanggal,
    jenis: r.jenis,
    jumlah: r.jumlah,
    akunId: r.akunId!,
    keAkunId: r.keAkunId,
    kategoriId: r.kategoriId,
    catatan: r.catatan,
    metode: r.metode,
    sumber: "teks",
  });
  let tambahan: string | null = null;
  if (r.jenis === "expense" && r.tenor && r.tenor > 1) tambahan = await pasangCicilan(tx, r.tenor);
  let judul: string | undefined;
  if (tx.jenis === "transfer") {
    const ke = k.akun.find((a) => a.id === tx.keAkunId);
    judul = ke?.kind === "paylater" ? "Paid off" : "Moved";
  }
  await kirimTx(ctx, (await getTx(tx.id)) ?? tx, today, judul);
  if (tambahan) await ctx.send(tambahan);
}

async function setorGoal(ctx: Ctx, goalId: number, jumlah: number, today: string): Promise<void> {
  await tambahSetoran(goalId, jumlah, today);
  const k = await ambilKeadaan(today);
  const g = k.goals.find((x) => x.id === goalId);
  if (!g) return void (await ctx.send("Goal not found."));
  await ctx.send(["🎯 " + `Set aside ${fmtRp(jumlah)} for ${g.icon} ${g.name}`, ...barisGoal(g, today)].join("\n"), [[{ text: "🎯 All goals", data: "fn:goals" }]]);
}

function barisGoal(g: Keadaan["goals"][number], today: string): string[] {
  const p = progresGoal(g, today);
  const bar = `${"█".repeat(Math.round(p.persen / 10))}${"░".repeat(10 - Math.round(p.persen / 10))}`;
  const lines = [`${bar} ${p.persen}% · ${fmtRp(g.terkumpul)} of ${fmtRp(g.targetIdr)}`];
  if (p.tercapai) lines.push("🎉 Goal reached!");
  else if (p.perBulan != null) lines.push(`${p.terlambat ? "Past the deadline. " : ""}Need ${fmtRp(p.perBulan)}/month for ${p.bulanTersisa} month${p.bulanTersisa === 1 ? "" : "s"} (until ${tglSingkat(g.deadline!)})`);
  else lines.push(`${fmtRp(p.sisa)} to go (no deadline set)`);
  return lines;
}

// ---------- Foto struk / bukti bayar ----------

export async function handleStruk(ctx: Ctx, fileId: string, caption?: string): Promise<void> {
  if (!(await siap(ctx))) return;
  const today = ctx.today ?? todayWIB();
  await ctx.send("🧾 Reading the receipt…");
  const file = ctx.downloadPhoto ? await ctx.downloadPhoto(fileId) : null;
  if (!file) return void (await ctx.send("Couldn’t download the photo 😅 Send it again."));
  if (file.bytes.byteLength > MAX_IMAGE_BYTES) return void (await ctx.send("That photo is too big (5 MB max). Resend it as a normal photo, not a file."));

  const [k, ingat] = await Promise.all([ambilKeadaan(today), ingatanKategori()]);
  const mime = file.mime as ImageType;
  const base64 = Buffer.from(file.bytes).toString("base64");
  const namaKat = k.kategori.filter((c) => c.kind === "expense").map((c) => ({ name: c.name, hint: c.hint }));
  const [path, hasil] = await Promise.all([
    uploadPhoto(file.bytes, mime).catch((e) => {
      console.error("Receipt upload failed:", String(e));
      return null;
    }),
    bacaStruk(base64, mime, namaKat, caption),
  ]);

  if (!hasil.ok) return void (await ctx.send(`😅 ${hasil.reason}`));
  const d = hasil.data;
  if (!d.ada_transaksi) return void (await ctx.send("That doesn’t look like a receipt or payment proof 🤔 Try a clearer photo, or type it: warteg 25rb"));
  const isian = siapkanDariStruk(d, { akun: k.akun, kategori: k.kategori, ingat, today, caption });
  if (!isian) return void (await ctx.send("I couldn’t read the total. Type it instead, like: indomaret 87rb"));

  const aman = d.keyakinan === "tinggi" ? "" : `\n⚠️ ${d.keyakinan === "rendah" ? "Low" : "Medium"} confidence on the total. Check the amount before saving.`;
  const metode = !isian.akunDikenali ? `\nPaid from: I picked ${namaAkun(isian.akunId, k)}${isian.metodeTeks ? ` (the receipt says "${isian.metodeTeks}")` : ""}. Tap 🏦 Account if that’s wrong.` : "";

  // Struk campur (mis. sabun + camilan): pisah per pos. Kode yang membagi total, pajak ikut dibagi sebanding.
  const split = isian.item.length > 0 ? alokasiStruk(isian.item, isian.jumlah) : null;
  if (split && split.grup.length >= 2) {
    const ids: number[] = [];
    for (const g of split.grup) {
      const t = await buatTx({
        tanggal: isian.tanggal, jenis: "expense", jumlah: g.jumlah, akunId: isian.akunId, kategoriId: g.kategoriId, catatan: catatanGrup(isian.toko, g),
        metode: isian.metode, sumber: "foto", fotoPath: path, status: "draft", aiRaw: d,
      });
      ids.push(t.id);
    }
    const { text, keyboard } = await tampilSplit(ids, today);
    const extra = split.selisih !== 0 ? `\nTax, service, or discounts (${fmtRp(Math.abs(split.selisih))}${split.selisih < 0 ? " off" : ""}) are shared in proportion, so the parts add up to what you paid.` : "";
    const tak = split.wajar ? "" : "\n⚠️ The item prices don’t add up to the total. Some lines may be missing, so check it.";
    return void (await ctx.send(text + extra + tak + metode + aman, keyboard));
  }

  // Satu pos saja: pakai pos barang-barangnya (lebih tepat dari tebakan keseluruhan)
  const kategoriId = split && split.grup.length === 1 && split.grup[0].kategoriId != null ? split.grup[0].kategoriId : isian.kategoriId;
  const tx = await buatTx({
    tanggal: isian.tanggal, jenis: "expense", jumlah: isian.jumlah, akunId: isian.akunId, kategoriId, catatan: isian.catatan,
    metode: isian.metode, sumber: "foto", fotoPath: path, status: "draft", aiRaw: d,
  });
  const { text, keyboard } = await tampilTx(tx, today, "Receipt:");
  await ctx.send(text + metode + aman, keyboard);
}

/** Ringkasan satu struk yang dipisah jadi beberapa draft (dibangun dari drafnya, jadi selalu sesuai isi database). */
async function tampilSplit(ids: number[], today: string): Promise<{ text: string; keyboard: Keyboard }> {
  const txs = (await Promise.all(ids.map((id) => getTx(id)))).filter((t): t is Tx => t != null);
  const k = await ambilKeadaan(today);
  const total = txs.reduce((a, t) => a + t.jumlah, 0);
  const t0 = txs[0];
  const lines = [`🧾 Receipt split into ${txs.length} entries · ${fmtRp(total)}`];
  if (t0) lines.push(`${namaAkun(t0.akunId, k)}${t0.metode ? ` via ${LABEL_METODE[t0.metode]}` : ""} · ${tglLabel(t0.tanggal, today)}`);
  for (const t of txs) lines.push(`• ${namaKategori(t.kategoriId, k)} ${fmtRp(t.jumlah)}${t.catatan?.includes(": ") ? ` (${t.catatan.split(": ").slice(1).join(": ")})` : ""}`);
  const j = ids.join(",");
  return {
    text: lines.join("\n"),
    keyboard: [[{ text: "✅ Save all", data: `fn:sa:${j}` }], [{ text: "🏦 Account", data: `fn:aa:${j}` }, { text: "1️⃣ One entry", data: `fn:mg:${j}` }, { text: "🗑️ Discard", data: `fn:da:${j}` }]],
  };
}

const bacaIds = (teks: string | undefined): number[] => (teks ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 8);

async function callbackSplit(ctx: Ctx, aksi: string, p: string[], today: string): Promise<void> {
  const ubah = async (teks: string, keyboard?: Keyboard) => (ctx.edit ? ctx.edit(teks, keyboard) : ctx.send(teks, keyboard));
  const ids = bacaIds(aksi === "ab" ? p[3] : p[2]);
  const txs = (await Promise.all(ids.map((id) => getTx(id)))).filter((t): t is Tx => t != null);
  if (txs.length === 0) return void (await ubah("Those entries no longer exist (maybe already saved or deleted)."));
  const idsAda = txs.map((t) => t.id);

  if (aksi === "sa") {
    for (const t of txs) if (t.status === "draft") await ubahTx(t.id, { status: "tersimpan" });
    const k = await ambilKeadaan(today, undefined, txs[0].tanggal);
    const lines = [`✅ Saved ${txs.length} entries · ${fmtRp(txs.reduce((a, t) => a + t.jumlah, 0))}`];
    for (const t of txs) lines.push(`• ${namaKategori(t.kategoriId, k)} ${fmtRp(t.jumlah)}`);
    const dilaporkan = new Set<number>();
    for (const t of txs) {
      const pos = t.kategoriId == null ? null : k.pos.find((x) => x.kategoriId === t.kategoriId);
      if (pos && !dilaporkan.has(pos.kategoriId)) {
        dilaporkan.add(pos.kategoriId);
        lines.push(...teksPos(pos));
      }
    }
    return void (await ubah(lines.join("\n")));
  }
  if (aksi === "da") {
    for (const t of txs) if (t.status === "draft") await hapusTx(t.id);
    return void (await ubah("🗑️ Discarded the receipt."));
  }
  if (aksi === "mg") {
    const [pertama, ...lain] = txs;
    for (const t of lain) await hapusTx(t.id);
    const jumlah = txs.reduce((a, t) => a + t.jumlah, 0);
    const catatan = pertama.catatan?.includes(": ") ? pertama.catatan.split(": ")[0] : pertama.catatan;
    await ubahTx(pertama.id, { jumlah, catatan });
    return void (await kirimTx(ctx, (await getTx(pertama.id))!, today, "Receipt:", true));
  }
  if (aksi === "aa") {
    const akun = await listAkun();
    const rows: Keyboard = akun.map((a) => [{ text: `${a.kind === "paylater" ? "💳" : a.kind === "cash" ? "👛" : "🏦"} ${a.name}`, data: `fn:ab:${a.id}:${idsAda.join(",")}` }]);
    rows.push([{ text: "← Back", data: `fn:vs:${idsAda.join(",")}` }]);
    return void (await ubah("Which account did you pay from?", rows));
  }
  if (aksi === "ab") {
    const akunId = Number(p[2]);
    for (const t of txs) await ubahTx(t.id, { akunId });
  }
  const { text, keyboard } = await tampilSplit(idsAda, today);
  await ubah(text, keyboard);
}

// ---------- Ringkasan, saldo, goals, budget ----------

export async function perintahUang(ctx: Ctx): Promise<void> {
  if (!(await siap(ctx))) return;
  const today = ctx.today ?? todayWIB();
  const k = await ambilKeadaan(today);
  const bank = k.saldo.filter((s) => s.kind !== "paylater");
  const pl = k.saldo.filter((s) => s.kind === "paylater" && s.saldo !== 0);
  const lines: string[] = [`💰 Money · ${tglSingkat(today)}`, ""];
  lines.push(...bank.map((s) => `🏦 ${s.name}: ${fmtRp(s.saldo)}`));
  if (pl.length) lines.push(...pl.map((s) => `💳 ${s.name} owed: ${fmtRp(s.saldo)}`));
  const fg = (Object.keys(k.perFungsi) as (keyof typeof k.perFungsi)[]).filter((f) => f !== "other" || k.perFungsi.other !== 0);
  if (fg.some((f) => k.perFungsi[f] !== 0)) lines.push(fg.map((f) => `${IKON_FUNGSI[f]} ${LABEL_FUNGSI[f]} ${fmtRpRingkas(k.perFungsi[f])}`).join(" · "));
  lines.push(`Total: ${fmtRp(k.kekayaan.uang)}${k.kekayaan.utang > 0 ? ` − owed ${fmtRp(k.kekayaan.utang)} = ${fmtRp(k.kekayaan.bersih)}` : ""}`);
  if (k.goals.some((g) => !g.isDone && g.terkumpul > 0)) lines.push(`Free after goals: ${fmtRp(k.bebas)}`);
  if (bank.every((s) => s.saldo === 0)) lines.push("", "Balances start at 0. Set the real ones: /balance bca 3.5jt");

  const b = k.bulan;
  lines.push("", `📅 This month`, `Income ${fmtRp(b.masuk)} · Spent ${fmtRp(b.keluar)} · Left ${fmtRp(b.sisa)}`);
  if (b.rataPerHari > 0) lines.push(`Average ${fmtRp(b.rataPerHari)}/day${b.proyeksiKeluar ? ` → about ${fmtRp(b.proyeksiKeluar)} by month end` : ""}`);
  const hariIni = k.txs.filter((t) => t.tanggal === today && t.jenis === "expense").reduce((a, t) => a + t.jumlah, 0);
  lines.push(`Today: ${fmtRp(hariIni)}`);
  for (const c of b.perKategori.slice(0, 4)) lines.push(`• ${namaKategori(c.kategoriId, k)} ${fmtRpRingkas(c.jumlah)} (${c.persen}%)`);

  await ctx.send(lines.join("\n"), [
    [{ text: "💰 Open Money", url: `${APP_URL}/uang` }, { text: "🎯 Goals", data: "fn:goals" }],
    [{ text: "📊 Budgets", data: "fn:bud" }, { text: "🧠 Week", data: "fn:rw" }, { text: "🧠 Month", data: "fn:rm" }],
  ]);
}

export async function perintahSaldo(ctx: Ctx, arg: string): Promise<void> {
  if (!(await siap(ctx))) return;
  const today = ctx.today ?? todayWIB();
  const k = await ambilKeadaan(today);
  if (!arg.trim()) {
    const lines = k.saldo.map((s) => (s.kind === "paylater" ? `💳 ${s.name} owed: ${fmtRp(s.saldo)}` : `🏦 ${s.name}: ${fmtRp(s.saldo)}`));
    lines.push("", "Set the real number: /balance bca 3.5jt (for a paylater, the amount you owe: /balance gopay later 300rb)");
    return void (await ctx.send(lines.join("\n")));
  }
  const kata = arg.trim().split(/\s+/);
  const uang = cariUang(kata);
  const nol = !uang && kata.some((t) => t === "0");
  if (!uang && !nol) return void (await ctx.send("Example: /balance bca 3.5jt"));
  const sisa = kata.filter((_, i) => !uang || i < uang.mulai || i >= uang.mulai + uang.panjang).join(" ");
  const akun = akunDariTeks(sisa, k.akun);
  if (!akun) return void (await ctx.send(`I don’t know that account. Yours: ${k.akun.map((a) => a.name).join(", ")}`));
  const target = uang ? uang.idr : 0;
  await aturSaldo(akun.id, target);
  await ctx.send(akun.kind === "paylater" ? `✅ ${akun.name}: you owe ${fmtRp(target)}` : `✅ ${akun.name} balance set to ${fmtRp(target)}`);
}

export async function perintahGoals(ctx: Ctx): Promise<void> {
  if (!(await siap(ctx))) return;
  const today = ctx.today ?? todayWIB();
  const k = await ambilKeadaan(today);
  if (k.goals.length === 0) return void (await ctx.send("No goals yet. Add them in the app: Money → Goals.", [[{ text: "🎯 Open Goals", url: `${APP_URL}/uang` }]]));
  const lines: string[] = ["🎯 Goals", ""];
  for (const g of k.goals.filter((x) => !x.isDone)) lines.push(`${g.icon} ${g.name}`, ...barisGoal(g, today), "");
  if (k.perluPerBulan > 0) {
    lines.push(`All goals with a deadline need ${fmtRp(k.perluPerBulan)}/month.`);
    if (k.rataTabungan != null) lines.push(`Your average left over (last full months): ${fmtRp(k.rataTabungan)}/month.`);
  }
  lines.push("", "Set money aside: nabung macbook 1jt");
  await ctx.send(lines.join("\n"));
}

const PERLU_018 = "📊 Budgets need one more setup step: run the 018_money_budget.sql file in Supabase (Claude Code will walk you through it).";

export async function perintahBudget(ctx: Ctx, arg: string): Promise<void> {
  if (!(await siap(ctx))) return;
  if (!(await budgetSiap())) return void (await ctx.send(PERLU_018));
  const today = ctx.today ?? todayWIB();
  const k = await ambilKeadaan(today);
  const ex = k.kategori.filter((c) => c.kind === "expense");
  if (!arg.trim()) {
    const lines = ["📊 Budgets · this month", ""];
    for (const p of k.pos) lines.push(...teksPos(p));
    if (k.pos.length === 0) lines.push("No budgets yet.");
    else lines.push("", `Left overall: ${fmtRp(k.totalPos.sisa)} of ${fmtRp(k.totalPos.totalBudget)}${k.totalPos.tanpaBudget > 0 ? ` · ${fmtRp(k.totalPos.tanpaBudget)} spent outside these` : ""}`);
    const tanpa = ex.filter((c) => !k.budget.has(c.id));
    if (tanpa.length) lines.push(`No budget yet: ${tanpa.map((c) => c.name).join(", ")}`);
    if (k.tabungan.items.length) lines.push(`💎 Savings plan: saved ${fmtRp(k.tabungan.totalDisetor)} of ${fmtRp(k.tabungan.totalBulanan)} this month`);
    const masuk = k.bulan.masuk > 0 ? k.bulan.masuk : (k.gajiBulanan ?? 0);
    if (masuk > 0) {
      const belum = masuk - k.totalPos.totalBudget - k.tabungan.totalBulanan;
      lines.push(belum === 0 ? "Every rupiah of your income has a job ✅" : belum > 0 ? `Not assigned yet: ${fmtRp(belum)} (income ${fmtRp(masuk)} − budgets − savings plan)` : `⚠️ Over-assigned by ${fmtRp(-belum)} (income ${fmtRp(masuk)})`);
    }
    lines.push("", "Set one: /budget food 2jt (stays for the next months until you change it) · remove: /budget food off");
    return void (await ctx.send(lines.join("\n"), [[{ text: "📊 Open Budget", url: `${APP_URL}/uang/budget` }]]));
  }
  const kata = arg.trim().split(/\s+/);
  const off = kata.some((t) => /^(off|hapus|remove|0)$/i.test(t));
  const uang = cariUang(kata);
  const q = kata.filter((t, i) => !(uang && i >= uang.mulai && i < uang.mulai + uang.panjang) && !/^(off|hapus|remove|0)$/i.test(t)).join(" ").toLowerCase();
  const kat = ex.find((c) => c.name.toLowerCase() === q) ?? ex.find((c) => c.name.toLowerCase().includes(q) || c.keywords.includes(q));
  if (!q || !kat) return void (await ctx.send(`Which category? ${ex.map((c) => c.name).join(", ")}`));
  const bulan = k.siklus.bulan;
  if (off) {
    await aturBudgetBulan(bulan, kat.id, 0);
    return void (await ctx.send(`✅ Removed the ${kat.name} budget from this month on.`));
  }
  if (!uang) return void (await ctx.send("Example: /budget food 2jt"));
  await aturBudgetBulan(bulan, kat.id, uang.idr);
  await ctx.send(`✅ ${kat.icon} ${kat.name} budget: ${fmtRp(uang.idr)} per month, from this month on.`);
}

const teksHariLagi = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);

const MAKS_TANGGAL = 4;

/** Daftar tagihan paylater per tanggal jatuh tempo (beberapa tanggal terdekat). */
export function teksTagihan(t: RingkasTagihan, semua = false): string[] {
  const lines: string[] = [];
  const tampil = semua ? t.grup : t.grup.slice(0, MAKS_TANGGAL);
  for (const g of tampil) {
    lines.push(`📅 ${tglSingkat(g.jatuhTempo)} (${g.hariLagi < 0 ? `${-g.hariLagi} day${g.hariLagi === -1 ? "" : "s"} overdue` : teksHariLagi(g.hariLagi)}): ${fmtRp(g.total)}`);
    for (const i of g.item) lines.push(`   💳 ${i.nama} ${fmtRp(i.jumlah)}${i.rincian.length > 1 || i.rincian[0]?.label !== "Purchases" ? ` (${i.rincian.map((r) => r.label).join(", ")})` : ""}`);
  }
  if (t.grup.length > tampil.length) {
    const sisa = t.grup.slice(tampil.length);
    lines.push(`…and ${sisa.length} more due date${sisa.length === 1 ? "" : "s"} until ${tglSingkat(sisa[sisa.length - 1].jatuhTempo)} (${fmtRp(sisa.reduce((a, g) => a + g.total, 0))})`);
  }
  if (t.tanpaTanggal.length) {
    lines.push(`❔ Due date not set: ${t.tanpaTanggal.map((x) => `${x.nama} ${fmtRp(x.jumlah)}`).join(", ")}`);
  }
  return lines;
}

/** /bills: tagihan paylater yang akan datang. */
export async function perintahTagihan(ctx: Ctx): Promise<void> {
  if (!(await siap(ctx))) return;
  const today = ctx.today ?? todayWIB();
  const k = await ambilKeadaan(today);
  if (k.tagihan.total === 0) {
    return void (await ctx.send("💳 No paylater bills right now. Anything you buy on paylater shows up here with its due date."));
  }
  const lines = ["💳 Paylater bills", "", ...teksTagihan(k.tagihan), "", `Total still owed: ${fmtRp(k.tagihan.total)}`];
  if (k.tagihan.cicilan.length) {
    lines.push("", "📆 Installments left");
    for (const c of k.tagihan.cicilan) lines.push(`• ${c.akunNama} · ${c.catatan || "installment"}: ${c.sisaBulan} month${c.sisaBulan === 1 ? "" : "s"} · ${fmtRp(c.sisaJumlah)} left (about ${fmtRp(c.perBulan)}/month)`);
  }
  for (const m of k.tagihan.tidakCocok) lines.push("", `⚠️ ${m.nama}: the installment schedule is ${fmtRp(m.kelebihan)} more than the debt you set. Check the balance in the app.`);
  lines.push("", "Paid one? Tap its button, or send: bayar traveloka 1jt bca");
  if (k.tagihan.tanpaTanggal.length) lines.push("Set the due dates in the app: Money → Accounts → Set.");
  const terdekat = [...new Set(k.tagihan.grup.flatMap((g) => g.item.map((i) => i.akunId)))].map((id) => tagihanTerdekat(k.tagihan, id)!);
  const tombol = terdekat.map((i): Button[] => [{ text: `✅ Paid ${i.nama} ${fmtRpRingkas(i.jumlah)} (${tglSingkat(i.jatuhTempo)})`, data: `fn:pb:${i.akunId}` }]);
  await ctx.send(lines.join("\n"), [...tombol, [{ text: "💰 Open Accounts", url: `${APP_URL}/uang/rekening` }]]);
}

/** Pengingat sebelum jatuh tempo (H-3, H-1, hari H). true kalau terkirim. */
export async function pengingatTagihan(ctx: Ctx): Promise<boolean> {
  const today = ctx.today ?? todayWIB();
  let k: Keadaan;
  try {
    k = await ambilKeadaan(today);
  } catch {
    return false;
  }
  const dekat = k.tagihan.grup.filter((g) => HARI_PENGINGAT.includes(g.hariLagi));
  if (dekat.length === 0) return false;
  const lines = ["💳 Paylater bill coming up", "", ...teksTagihan({ ...k.tagihan, grup: dekat, tanpaTanggal: [] }, true)];
  const utama = k.akun.find((a) => a.isDefault) ?? k.akun.find((a) => a.kind === "bank");
  const saldoUtama = utama ? (k.saldo.find((s) => s.id === utama.id)?.saldo ?? 0) : null;
  const perlu = dekat.reduce((a, g) => a + g.total, 0);
  if (utama && saldoUtama != null) lines.push("", saldoUtama >= perlu ? `${utama.name} has ${fmtRp(saldoUtama)}, enough to cover it ✅` : `⚠️ ${utama.name} has ${fmtRp(saldoUtama)}, short by ${fmtRp(perlu - saldoUtama)}. Move money in before the due date.`);
  const tombol = dekat.flatMap((g) => g.item).map((i): Button[] => [{ text: `✅ Paid ${i.nama} ${fmtRpRingkas(i.jumlah)}`, data: `fn:pb:${i.akunId}` }]);
  await ctx.send(lines.join("\n"), tombol);
  return true;
}

/** Tombol "Paid": catat pembayaran tagihan terdekat paylater itu dari rekening utama (transfer, nggak dihitung pengeluaran dobel). */
async function callbackBayarTagihan(ctx: Ctx, akunId: number, today: string): Promise<void> {
  const k = await ambilKeadaan(today);
  const pl = k.saldo.find((s) => s.id === akunId && s.kind === "paylater");
  if (!pl) return void (await ctx.send("I can’t find that paylater."));
  const tagihan = tagihanTerdekat(k.tagihan, akunId);
  if (pl.saldo <= 0 || !tagihan) return void (await ctx.send(`${pl.name}: nothing due, already paid ✅`));
  const sumber = k.akun.find((a) => a.isDefault && a.kind !== "paylater") ?? k.akun.find((a) => a.kind === "bank");
  if (!sumber) return void (await ctx.send("No account to pay from. Add one in the app: Money → Accounts."));
  const tx = await buatTx({ tanggal: today, jenis: "transfer", jumlah: Math.min(tagihan.jumlah, pl.saldo), akunId: sumber.id, keAkunId: pl.id, metode: "transfer", sumber: "teks" });
  await kirimTx(ctx, tx, today, `✅ Paid ${pl.name} bill of ${tglSingkat(tagihan.jatuhTempo)}`);
}

/** Uang cash di dompet dan stok bulanan. */
export async function perintahKas(ctx: Ctx): Promise<void> {
  if (!(await siap(ctx))) return;
  const today = ctx.today ?? todayWIB();
  const k = await ambilKeadaan(today);
  const dompet = k.saldo.find((s) => s.kind === "cash");
  if (!dompet) return void (await ctx.send("No cash wallet yet. Add one in the app: Money → Accounts (type Cash)."));
  const float = k.kasFloat ?? (await ambilKasFloat());
  const lines = [`👛 Cash in hand: ${fmtRp(dompet.saldo)}`];
  if (float) lines.push(dompet.saldo >= float ? `Monthly stock ${fmtRp(float)}: topped up ✅` : `Monthly stock ${fmtRp(float)}: top up ${fmtRp(float - dompet.saldo)} to be full`);
  else lines.push("Set a monthly cash stock in the app: Money → Accounts.");
  lines.push("", "Withdraw: tf 300rb bca ke cash · Spend: gorengan 5rb cash");
  await ctx.send(lines.join("\n"));
}

/** Ringkasan AI Money: /moneysummary [week|month|last week|last month]. */
export async function perintahRingkasan(ctx: Ctx, arg: string): Promise<void> {
  if (!(await siap(ctx))) return;
  if (!(await budgetSiap())) return void (await ctx.send(PERLU_018));
  const today = ctx.today ?? todayWIB();
  const a = arg.trim().toLowerCase();
  const lalu = /\b(last|prev|previous|lalu)\b/.test(a);
  const bulanan = /\b(month|bulan|monthly)\b/.test(a);
  const jenis = bulanan ? "month" : "week";
  const bulanIni = (await bulanBerjalan(today)).bulan;
  const period = bulanan ? (lalu ? geserBulan(bulanIni, -1) : bulanIni) : lalu ? addDays(awalMinggu(today), -7) : awalMinggu(today);
  await ctx.send("🧠 Writing your summary…");
  const r = await buatRingkasanUang(jenis, period, today);
  await ctx.send(r.ok ? r.teks + (r.pakaiAi ? "" : "\n\n(The AI was busy, so this is a plain version from the numbers.)") : `😅 ${r.error}`, [[{ text: "📊 Open Money", url: `${APP_URL}/uang` }]]);
}

/** Pengeluaran hari ini, satu per satu. */
export async function perintahHariIni(ctx: Ctx): Promise<void> {
  if (!(await siap(ctx))) return;
  const today = ctx.today ?? todayWIB();
  const k = await ambilKeadaan(today);
  const hari = k.txs.filter((t) => t.tanggal === today && t.jenis !== "transfer");
  if (hari.length === 0) return void (await ctx.send("Nothing logged today yet. Send e.g. warteg 25rb or a receipt photo."));
  const lines = hari.map((t) => `${t.jenis === "income" ? "💰 +" : "💸 "}${fmtRp(t.jumlah)} · ${namaKategori(t.kategoriId, k)}${t.catatan ? ` · ${t.catatan}` : ""} · ${namaAkun(t.akunId, k)}`);
  const total = hari.filter((t) => t.jenis === "expense").reduce((a, t) => a + t.jumlah, 0);
  await ctx.send(["🧾 Today", ...lines, "", `Spent: ${fmtRp(total)}`].join("\n"));
}

// ---------- Tombol ----------

export async function callbackUang(ctx: Ctx, data: string): Promise<boolean> {
  if (!data.startsWith("fn:")) return false;
  const today = ctx.today ?? todayWIB();
  const p = data.split(":");
  const aksi = p[1];

  if (aksi === "goals") {
    await perintahGoals(ctx);
    return true;
  }
  if (["sa", "da", "mg", "aa", "ab", "vs"].includes(aksi)) {
    await callbackSplit(ctx, aksi, p, today);
    return true;
  }
  if (aksi === "pb") {
    await callbackBayarTagihan(ctx, Number(p[2]), today);
    return true;
  }
  if (aksi === "bud") {
    await perintahBudget(ctx, "");
    return true;
  }
  if (aksi === "rw" || aksi === "rm") {
    await perintahRingkasan(ctx, aksi === "rm" ? "month" : "week");
    return true;
  }
  if (aksi === "t") {
    const goalId = Number(p[2]);
    const jumlah = Number(p[3]);
    if (Number.isInteger(goalId) && Number.isFinite(jumlah) && jumlah > 0) await setorGoal(ctx, goalId, jumlah, today);
    return true;
  }
  const id = Number(p[2]);
  if (!Number.isInteger(id) || id <= 0) return true;
  const tx = await getTx(id);
  const ubah = async (teks: string, keyboard?: Keyboard) => (ctx.edit ? ctx.edit(teks, keyboard) : ctx.send(teks, keyboard));
  if (!tx) {
    await ubah("That entry no longer exists (maybe deleted).");
    return true;
  }

  if (aksi === "ci") {
    const rows: Keyboard = [
      [{ text: "Pay in full", data: `fn:cn:${id}:1` }, { text: "2 months", data: `fn:cn:${id}:2` }, { text: "3 months", data: `fn:cn:${id}:3` }],
      [{ text: "6 months", data: `fn:cn:${id}:6` }, { text: "9 months", data: `fn:cn:${id}:9` }, { text: "12 months", data: `fn:cn:${id}:12` }],
      [{ text: "← Back", data: `fn:v:${id}` }],
    ];
    await ubah(`Pay ${fmtRp(tx.jumlah)} over how many months? Each month's share is added to that paylater's bills.`, rows);
    return true;
  }
  if (aksi === "cn") {
    const bulan = Number(p[3]);
    if (!Number.isInteger(bulan) || bulan < 1 || bulan > 36) return true;
    const gagal = await pasangCicilan(tx, bulan);
    await kirimTx(ctx, (await getTx(id))!, today, undefined, true);
    if (gagal) await ctx.send(gagal);
    return true;
  }
  if (aksi === "s") {
    await ubahTx(id, { status: "tersimpan" });
    await kirimTx(ctx, (await getTx(id))!, today, tx.jenis === "income" ? "Income" : "Spent", true);
  } else if (aksi === "d") {
    await hapusTx(id);
    await ubah(`🗑️ Deleted ${fmtRp(tx.jumlah)}${tx.catatan ? ` (${tx.catatan})` : ""}.`);
  } else if (aksi === "c") {
    const k = await ambilKeadaan(today);
    const daftar = k.kategori.filter((c) => c.kind === (tx.jenis === "income" ? "income" : "expense"));
    const rows: Keyboard = [];
    for (let i = 0; i < daftar.length; i += 2) rows.push(daftar.slice(i, i + 2).map((c) => ({ text: `${c.icon} ${c.name}`, data: `fn:k:${id}:${c.id}` })));
    rows.push([{ text: "← Back", data: `fn:v:${id}` }]);
    await ubah("Pick a category:", rows);
  } else if (aksi === "k") {
    const katId = Number(p[3]);
    await ubahTx(id, { kategoriId: katId });
    await ingatKategori(tx.catatan, katId);
    await kirimTx(ctx, (await getTx(id))!, today, undefined, true);
  } else if (aksi === "a") {
    const k = await ambilKeadaan(today);
    const rows: Keyboard = k.akun.filter((a) => tx.jenis === "expense" || a.kind !== "paylater").map((a) => [{ text: `${a.kind === "paylater" ? "💳" : "🏦"} ${a.name}`, data: `fn:b:${id}:${a.id}` }]);
    rows.push([{ text: "← Back", data: `fn:v:${id}` }]);
    await ubah("Which account?", rows);
  } else if (aksi === "m") {
    const rows: Keyboard = [];
    for (let i = 0; i < METODE.length; i += 3) rows.push(METODE.slice(i, i + 3).map((m) => ({ text: `${IKON_METODE[m]} ${LABEL_METODE[m]}`, data: `fn:n:${id}:${m}` })));
    rows.push([{ text: "← Back", data: `fn:v:${id}` }]);
    await ubah("How did you pay?", rows);
  } else if (aksi === "n") {
    const m = bacaMetode(p[3]);
    if (m) await ubahTx(id, { metode: m });
    if (m === "cash" && tx.jenis !== "transfer") {
      const dompet = (await listAkun()).find((a) => a.kind === "cash");
      if (dompet && tx.akunId !== dompet.id) await ubahTx(id, { akunId: dompet.id });
    }
    await kirimTx(ctx, (await getTx(id))!, today, undefined, true);
  } else if (aksi === "b") {
    await ubahTx(id, { akunId: Number(p[3]) });
    await kirimTx(ctx, (await getTx(id))!, today, undefined, true);
  } else if (aksi === "v") {
    await kirimTx(ctx, tx, today, undefined, true);
  }
  return true;
}

/** Pengingat malam: kirim hanya kalau belum ada catatan pengeluaran hari ini. true kalau terkirim. */
export async function pengingatUang(ctx: Ctx): Promise<boolean> {
  const today = ctx.today ?? todayWIB();
  let txs: Tx[];
  try {
    txs = await semuaTx();
  } catch {
    return false; // SQL 016 belum dijalankan
  }
  const mulai = await ambilMulai();
  if (mulai && today < mulai) return false; // belum waktunya mencatat
  if (txs.some((t) => t.tanggal === today && t.jenis === "expense")) return false;
  await ctx.send("💸 No spending logged today. Did you spend anything? Send it like: warteg 25rb, or a receipt photo.");
  return true;
}

/** Hari pertama siklus bulan (tanggal 1, atau tanggal gajian): ringkasan siklus yang baru lewat. true kalau terkirim. */
export async function ringkasanBulanLalu(ctx: Ctx): Promise<boolean> {
  const today = ctx.today ?? todayWIB();
  let k: Keadaan;
  try {
    const { mulaiSiklus } = await ambilPengaturan();
    const siklusIni = bulanDari(today, mulaiSiklus);
    if (today !== awalSiklus(siklusIni, mulaiSiklus)) return false;
    k = await ambilKeadaan(today, geserBulan(siklusIni, -1));
  } catch {
    return false;
  }
  if (k.mulai && today < k.mulai) return false;
  const b = k.bulan;
  if (b.masuk === 0 && b.keluar === 0) return false;
  const lines = [`📅 ${k.siklus.label} recap`, `Income ${fmtRp(b.masuk)} · Spent ${fmtRp(b.keluar)} · Left ${fmtRp(b.sisa)}${b.masuk > 0 ? ` (${b.persenSisa}%)` : ""}`];
  for (const c of b.perKategori.slice(0, 5)) lines.push(`• ${namaKategori(c.kategoriId, k)} ${fmtRp(c.jumlah)} (${c.persen}%)`);
  const hemat = k.pos.filter((p) => !p.tetap && p.sisa > 0);
  const totalHemat = hemat.reduce((a, p) => a + p.sisa, 0);
  const tombol: Keyboard = [];
  if (totalHemat > 0) {
    lines.push("", `🧹 Left unspent in your budgets: ${fmtRp(totalHemat)}`, hemat.map((p) => `${p.icon} ${p.nama} ${fmtRp(p.sisa)}`).join(" · "), "Put it to work so it doesn’t quietly get spent: tap a goal, or send e.g. nabung macbook 500rb.");
    for (const g of k.goals.filter((x) => !x.isDone).slice(0, 4)) tombol.push([{ text: `${g.icon} ${g.name} +${fmtRpRingkas(totalHemat)}`, data: `fn:t:${g.id}:${totalHemat}` }]);
  }
  lines.push("", `Net worth now: ${fmtRp(k.kekayaan.bersih)}`);
  await ctx.send(lines.join("\n"), [...tombol, [{ text: "💰 Open Money", url: `${APP_URL}/uang` }]]);
  return true;
}

