// Bikin ulang semua ikon app (PWA, favicon, apple) dari satu desain SVG.
// Cara pakai: node scripts/buat-ikon.mjs
// Desain: dua cincin progres (hijau = gym, biru = money) dengan centang di tengah = "daily tracker".
import sharp from "sharp";
import { writeFileSync } from "node:fs";

const BG = "#0a1f18";
const HIJAU = "#34d399";
const BIRU = "#38bdf8";
const MINT = "#ecfdf5";

const cincin = (r, lebar, persen, warna) => {
  const k = 2 * Math.PI * r;
  return `
    <circle cx="256" cy="256" r="${r}" fill="none" stroke="#ffffff" stroke-opacity="0.09" stroke-width="${lebar}"/>
    <circle cx="256" cy="256" r="${r}" fill="none" stroke="${warna}" stroke-width="${lebar}" stroke-linecap="round"
      stroke-dasharray="${(k * persen).toFixed(1)} ${k.toFixed(1)}" transform="rotate(-90 256 256)"/>`;
};

const isi = `
  ${cincin(152, 46, 0.78, HIJAU)}
  ${cincin(90, 42, 0.62, BIRU)}
  <path d="M229 257 L250 278 L287 236" fill="none" stroke="${MINT}" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/>`;

// bentuk: "bulat" = sudut membulat + transparan (ikon biasa) · "penuh" = kotak penuh (maskable, apple)
const svg = (bentuk) => `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" ${bentuk === "bulat" ? 'rx="112"' : ""} fill="${BG}"/>${isi}
</svg>`;

const png = (bentuk, ukuran) => sharp(Buffer.from(svg(bentuk))).resize(ukuran, ukuran).png().toBuffer();

writeFileSync("public/icon-512.png", await png("bulat", 512));
writeFileSync("public/icon-192.png", await png("bulat", 192));
writeFileSync("public/icon-maskable-512.png", await png("penuh", 512));
writeFileSync("app/icon.png", await png("bulat", 512));
writeFileSync("app/apple-icon.png", await png("penuh", 180));

// favicon.ico berisi PNG 16/32/48
const ukuran = [16, 32, 48];
const gambar = await Promise.all(ukuran.map((u) => png("bulat", u)));
const kepala = Buffer.alloc(6);
kepala.writeUInt16LE(0, 0);
kepala.writeUInt16LE(1, 2);
kepala.writeUInt16LE(ukuran.length, 4);
let offset = 6 + 16 * ukuran.length;
const daftar = gambar.map((g, i) => {
  const e = Buffer.alloc(16);
  e.writeUInt8(ukuran[i], 0);
  e.writeUInt8(ukuran[i], 1);
  e.writeUInt16LE(1, 4);
  e.writeUInt16LE(32, 6);
  e.writeUInt32LE(g.length, 8);
  e.writeUInt32LE(offset, 12);
  offset += g.length;
  return e;
});
writeFileSync("app/favicon.ico", Buffer.concat([kepala, ...daftar, ...gambar]));
console.log("Ikon selesai dibuat.");
