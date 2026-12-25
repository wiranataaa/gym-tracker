"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { IKON_METODE, LABEL_METODE, METODE, type Metode } from "@/lib/finance/metode.ts";
import { alokasiStruk } from "@/lib/finance/split.ts";
import { bacaRp, fmtRp } from "@/lib/finance/uang.ts";
import { perkecilFoto } from "../_components/perkecilFoto.ts";
import { bacaStrukApp, batalStrukApp, simpanStrukApp, type StrukBaca } from "./strukActions.ts";

type Tahap = "diam" | "membaca" | "periksa";
type Baca = Extract<StrukBaca, { ok: true }>;
export type PilihanAkun = { id: number; nama: string; paylater: boolean; kas: boolean };
export type PilihanKat = { id: number; label: string; /** pos ini tagihan paylater: memilihnya berarti membayar tagihan */ tagihanAkunId?: number };
type ItemUi = { nama: string; harga: number; kategoriId: number | null; awal: number | null };

const chip = (aktif: boolean) => `rounded-full px-3.5 py-2 text-sm ${aktif ? "bg-emerald-500 font-semibold text-emerald-950" : "bg-white/10 text-slate-200"}`;
const ikonAkun = (a: PilihanAkun) => (a.paylater ? "Paylater" : a.kas ? "Cash" : "Bank");

export function FotoStruk({ akun, kategori, hariIni }: { akun: PilihanAkun[]; kategori: PilihanKat[]; hariIni: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [tahap, setTahap] = useState<Tahap>("diam");
  const [hasil, setHasil] = useState<Baca | null>(null);
  const [jumlah, setJumlah] = useState("");
  const [catatan, setCatatan] = useState("");
  const [tanggal, setTanggal] = useState(hariIni);
  const [kategoriId, setKategoriId] = useState<number | null>(null);
  const [akunId, setAkunId] = useState<number | null>(null);
  const [metode, setMetode] = useState<Metode | null>(null);
  const [items, setItems] = useState<ItemUi[]>([]);
  const [pecah, setPecah] = useState(false);
  const [bulan, setBulan] = useState(1);
  const [pesan, setPesan] = useState<{ jenis: "error" | "ok"; teks: string } | null>(null);
  const [pending, start] = useTransition();
  const [foto, setFoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!foto) return setPreview(null);
    const url = URL.createObjectURL(foto);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [foto]);

  const kas = akun.find((a) => a.kas) ?? null;
  const namaKat = (id: number | null) => kategori.find((c) => c.id === id)?.label ?? "Uncategorized";

  const total = bacaRp(jumlah) ?? 0;
  const split = useMemo(() => alokasiStruk(items.map((i) => ({ nama: i.nama, harga: i.harga, kategoriId: i.kategoriId })), total), [items, total]);
  const bisaPecah = items.length >= 2 && split.grup.length >= 2;
  const pecahAktif = pecah && bisaPecah;
  // Pos tagihan paylater hanya bisa dibayar dari bank atau cash
  const tagihanKat = (id: number | null) => akun.find((a) => a.id === kategori.find((c) => c.id === id)?.tagihanAkunId);
  const tagihan = pecahAktif ? split.grup.map((x) => tagihanKat(x.kategoriId)).find(Boolean) : tagihanKat(kategoriId);
  const sumber = tagihan ? akun.filter((a) => !a.paylater) : akun;
  const dipilih = sumber.find((a) => a.id === akunId) ?? null;
  const lewatPaylater = dipilih?.paylater ?? false;

  async function pilihFoto(file: File | undefined) {
    if (!file) return;
    setPesan(null);
    setTahap("membaca");
    try {
      const kecil = await perkecilFoto(file, 1600, "struk.jpg");
      setFoto(kecil);
      const fd = new FormData();
      fd.set("foto", kecil);
      const r = await bacaStrukApp(fd);
      if (!r.ok) {
        setPesan({ jenis: "error", teks: r.error });
        setTahap("diam");
        return;
      }
      setHasil(r);
      setJumlah(String(r.jumlah));
      setCatatan(r.catatan);
      setTanggal(r.tanggal);
      setKategoriId(r.kategoriId);
      setAkunId(r.akunId);
      setMetode(r.metode);
      setBulan(1);
      const daftar = r.item.map((i) => ({ nama: i.nama, harga: i.harga, kategoriId: i.kategoriId, awal: i.kategoriId }));
      setItems(daftar);
      setPecah(new Set(daftar.map((i) => i.kategoriId)).size >= 2);
      setTahap("periksa");
    } catch {
      setPesan({ jenis: "error", teks: "Couldn’t process that photo. Try another one." });
      setTahap("diam");
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  function batal() {
    const path = hasil?.fotoPath ?? null;
    setTahap("diam");
    setHasil(null);
    setFoto(null);
    if (path) void batalStrukApp(path);
  }

  function pilihMetode(m: Metode) {
    const baru = metode === m ? null : m;
    setMetode(baru);
    // bayar cash = uangnya keluar dari dompet cash
    if (baru === "cash" && kas) setAkunId(kas.id);
  }

  function pilihAkun(a: PilihanAkun) {
    setAkunId(a.id);
    if (a.kas) setMetode("cash");
    else if (metode === "cash") setMetode(null);
  }

  function simpan() {
    if (!hasil || !dipilih) return;
    setPesan(null);
    start(async () => {
      const r = await simpanStrukApp({
        fotoPath: hasil.fotoPath, jumlah, catatan, toko: hasil.toko, tanggal, kategoriId, akunId: dipilih.id, metode, bulan: lewatPaylater ? bulan : 1,
        item: pecahAktif ? items.map((i) => ({ nama: i.nama, harga: i.harga, kategoriId: i.kategoriId, diubah: i.kategoriId !== i.awal })) : null,
      });
      if (!r.ok) {
        setPesan({ jenis: "error", teks: r.error });
        return;
      }
      setPesan({ jenis: "ok", teks: r.entri > 1 ? `Saved as ${r.entri} entries. They’re in the list below.` : "Saved. It’s in the list below." });
      setTahap("diam");
      setHasil(null);
      setFoto(null);
    });
  }

  const field = "mt-1 w-full rounded-xl bg-black/30 px-3 py-2.5 text-base text-slate-100 outline-none ring-1 ring-white/10 focus:ring-emerald-400/60";

  return (
    <section className="space-y-3 rounded-2xl border border-white/5 bg-white/[0.04] p-4">
      <p className="font-medium">Scan a receipt</p>

      {tahap === "diam" && (
        <>
          <p className="text-xs text-slate-400">Take or pick a photo of a receipt, QRIS screen, or transfer proof. The AI reads the shop, items and total, then you choose the budget category and what you paid with. Nothing is saved until you tap Save.</p>
          <input ref={input} type="file" accept="image/*" onChange={(e) => pilihFoto(e.target.files?.[0])} className="hidden" id="foto-struk" />
          <label htmlFor="foto-struk" className="block cursor-pointer rounded-xl bg-emerald-500 px-4 py-3.5 text-center font-semibold text-emerald-950 active:scale-[0.98]">
            Take or choose photo
          </label>
        </>
      )}

      {tahap === "membaca" && <p className="animate-pulse py-4 text-center text-sm text-slate-300">Reading the receipt…</p>}

      {tahap === "periksa" && hasil && (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl bg-black/20 p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {preview && <img src={preview} alt="Your receipt" className="h-20 w-16 shrink-0 rounded-lg object-cover" />}
            <div className="min-w-0">
              <p className="truncate font-medium">{hasil.toko || "Receipt"}</p>
              <p className="text-xl font-semibold">{fmtRp(hasil.jumlah)}</p>
              <p className="text-xs text-slate-400">{hasil.item.length > 0 ? `${hasil.item.length} ${hasil.item.length === 1 ? "item" : "items"} read` : "No item list on this one"}</p>
            </div>
          </div>
          {hasil.keyakinan !== "tinggi" && (
            <p className="rounded-xl bg-amber-400/10 p-3 text-xs text-amber-100">
              {hasil.keyakinan === "rendah" ? "Low" : "Medium"} confidence on the total. Compare it with the photo before saving.
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-xs text-slate-400">
              Total paid (Rp)
              <input value={jumlah} onChange={(e) => setJumlah(e.target.value)} inputMode="decimal" className={field} />
            </label>
            <label className="block text-xs text-slate-400">
              Date
              <input type="date" value={tanggal} max={hariIni} onChange={(e) => setTanggal(e.target.value)} className={field} />
            </label>
          </div>
          <label className="block text-xs text-slate-400">
            What it was
            <input value={catatan} onChange={(e) => setCatatan(e.target.value)} maxLength={120} className={field} />
          </label>

          {items.length >= 2 && (
            <div className="space-y-2 rounded-xl bg-black/20 p-3">
              <label className="flex items-center gap-2 text-sm text-slate-200">
                <input type="checkbox" checked={pecahAktif} disabled={!bisaPecah} onChange={(e) => setPecah(e.target.checked)} className="size-4 accent-emerald-500" />
                Split by category{bisaPecah ? ` (${split.grup.length} entries)` : " (all items share one category)"}
              </label>
              <details open>
                <summary className="cursor-pointer text-xs text-slate-400">{items.length} items on the receipt</summary>
                <div className="mt-2 space-y-2">
                  {items.map((it, idx) => (
                    <div key={`${it.nama}-${idx}`} className="rounded-lg bg-black/20 p-2">
                      <div className="flex items-baseline justify-between gap-2 text-sm">
                        <span className="min-w-0 truncate">{it.nama}</span>
                        <span className="shrink-0 text-slate-300">{fmtRp(it.harga)}</span>
                      </div>
                      <select
                        value={it.kategoriId ?? ""}
                        onChange={(e) => setItems((arr) => arr.map((x, i) => (i === idx ? { ...x, kategoriId: e.target.value ? Number(e.target.value) : null } : x)))}
                        className="mt-1.5 w-full rounded-lg bg-black/30 px-2 py-1.5 text-sm text-slate-100 outline-none ring-1 ring-white/10"
                      >
                        <option value="">Uncategorized</option>
                        {kategori.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </details>
              {pecahAktif && (
                <div className="space-y-1 border-t border-white/10 pt-2 text-sm">
                  {split.grup.map((g) => (
                    <div key={g.kategoriId ?? "x"} className="flex items-baseline justify-between gap-2">
                      <span className="min-w-0 truncate">{namaKat(g.kategoriId)}</span>
                      <b className="shrink-0">{fmtRp(g.jumlah)}</b>
                    </div>
                  ))}
                  <p className="pt-1 text-xs text-slate-500">
                    {split.selisih !== 0 ? `Tax, service, or discounts (${fmtRp(Math.abs(split.selisih))}${split.selisih < 0 ? " off" : ""}) are shared in proportion, so ` : ""}the parts add up to exactly {fmtRp(total)}.
                  </p>
                  {!split.wajar && <p className="text-xs text-amber-200">The item prices don’t add up to the total, so some lines may be missing. Check before saving.</p>}
                </div>
              )}
            </div>
          )}

          {!pecahAktif && (
            <label className="block text-xs text-slate-400">
              Category
              <select value={kategoriId ?? ""} onChange={(e) => setKategoriId(e.target.value ? Number(e.target.value) : null)} className={field}>
                <option value="">Uncategorized</option>
                {kategori.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          {tagihan && (
            <p className="rounded-xl bg-sky-400/10 px-3 py-2 text-xs text-sky-200">
              {tagihan.nama} is a bill, so that part is saved as a payment: your debt goes down and the budget is marked paid.
            </p>
          )}

          <div>
            <p className="mb-1.5 text-xs text-slate-400">Paid from</p>
            <div className="flex flex-wrap gap-2">
              {sumber.map((a) => (
                <button key={a.id} onClick={() => pilihAkun(a)} className={chip(akunId === a.id)}>
                  {ikonAkun(a)} {a.nama}
                </button>
              ))}
            </div>
            {hasil.metodeTeks && <p className="mt-1.5 text-xs text-slate-500">The receipt says: “{hasil.metodeTeks}”</p>}
          </div>

          {lewatPaylater && (
            <div>
              <p className="mb-1.5 text-xs text-slate-400">Pay over</p>
              <div className="flex flex-wrap gap-2">
                {[1, 2, 3, 6, 9, 12].map((n) => (
                  <button key={n} onClick={() => setBulan(n)} className={chip(bulan === n)}>
                    {n === 1 ? "Pay in full" : `${n} months`}
                  </button>
                ))}
              </div>
              {bulan > 1 && total > 0 && <p className="mt-1.5 text-xs text-slate-500">About {fmtRp(Math.floor(total / bulan))} a month, added to that paylater’s bills.</p>}
            </div>
          )}

          <div>
            <p className="mb-1.5 text-xs text-slate-400">How you paid</p>
            <div className="flex flex-wrap gap-2">
              {METODE.map((m) => (
                <button key={m} onClick={() => pilihMetode(m)} className={chip(metode === m)}>
                  {IKON_METODE[m]} {LABEL_METODE[m]}
                </button>
              ))}
            </div>
            {kas && <p className="mt-1.5 text-xs text-slate-500">Cash comes out of your {kas.nama} wallet.</p>}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button disabled={pending || !dipilih} onClick={simpan} className="rounded-xl bg-emerald-500 py-3.5 font-semibold text-emerald-950 active:scale-[0.98] disabled:opacity-60">
              {pending ? "Saving…" : pecahAktif ? `Save ${split.grup.length} entries` : "Save"}
            </button>
            <button disabled={pending} onClick={batal} className="rounded-xl bg-white/10 py-3.5 disabled:opacity-60">
              Cancel
            </button>
          </div>
          {!dipilih && <p className="text-xs text-slate-500">Choose what you paid from to save.</p>}
        </div>
      )}

      {pesan && <p className={`rounded-xl px-3 py-2.5 text-sm ${pesan.jenis === "error" ? "bg-red-500/10 text-red-200" : "bg-emerald-500/10 text-emerald-200"}`}>{pesan.teks}</p>}
    </section>
  );
}
