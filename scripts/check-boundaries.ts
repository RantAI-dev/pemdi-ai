#!/usr/bin/env bun
// Arah dependensi UI (docs/core/specs/fe-4.md, bagian a). Sukses: `boundaries: ok`; gagal: tiap
// pelanggaran satu baris di stderr, keluar 1. `--strict` juga menggagalkan daftar sementara.
import { existsSync, statSync } from "node:fs";
import { posix } from "node:path";
import { Glob } from "bun";

const strict = process.argv.includes("--strict");

// Modul src/lib yang murni, aman untuk kode klien.
const MURNI = new Set([
  "utils",
  "fitur",
  "kerangka",
  "makro-hitung",
  "makro-tampil",
  "nilai-tampil",
  "prosn-hitung",
  "prosn-tampil",
  "spm-hitung",
  "spm-tampil",
  "sumber-tampil",
]);

// Impor lintas rute yang sudah ada sebelum aturan 2. Berkurang oleh FE-4 bagian b; jangan ditambah.
const RUTE_SEMENTARA = new Set([
  "src/app/indeks/page.tsx @/app/dasbor",
  "src/app/indikator/page.tsx @/app/dasbor",
  "src/app/temuan/page.tsx @/app/dasbor",
  "src/app/page.tsx @/app/dashboard-pemdi/dasbor-pemdi",
]);

// Tidak ada titik koma atau kutip di antara kata kunci dan `from`, jadi satu cocokan = satu pernyataan.
const IMPOR = /\b(?:import|export)\s+(type\s+)?(?:[^;"'`]*?\sfrom\s*)?["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']/g;

const failures: string[] = [];
let tipeServer = 0;

/** `@/x` atau `./x` → path repo `src/...`; paket npm → null. */
function resolve(file: string, spec: string): string | null {
  if (spec.startsWith("@/")) return `src/${spec.slice(2)}`;
  if (spec.startsWith(".")) return posix.join(posix.dirname(file), spec);
  return null;
}

/** Segmen pertama di bawah `root`, hanya bila path punya folder di bawahnya. */
function segmen(path: string, root: string): string | null {
  if (!path.startsWith(root)) return null;
  const parts = path.slice(root.length).split("/");
  return parts.length > 1 ? (parts[0] ?? null) : null;
}

/** Folder rute yang dituju: `src/app/<seg>/…` atau folder `src/app/<seg>` itu sendiri (index). */
function ruteTujuan(target: string): string | null {
  const seg = segmen(target, "src/app/");
  if (seg !== null || !target.startsWith("src/app/")) return seg;
  return existsSync(target) && statSync(target).isDirectory() ? target.slice("src/app/".length) : null;
}

function lineOf(text: string, index: number): number {
  return text.slice(0, index).split("\n").length;
}

function cekImpor(file: string, text: string): void {
  const fitur = segmen(file, "src/features/");
  const rute = file.startsWith("src/app/") ? segmen(file, "src/app/") : undefined;
  for (const m of text.matchAll(IMPOR)) {
    const spec = m[2] ?? m[3];
    if (!spec) continue;
    const target = resolve(file, spec);
    if (!target) continue;
    const at = `${file}:${lineOf(text, m.index)}`;

    // 1. UI tidak menyentuh server.
    if (fitur !== null && target.startsWith("src/lib/")) {
      const modul = target.slice("src/lib/".length).replace(/\.tsx?$/, "");
      if (!MURNI.has(modul)) {
        if (m[1]) tipeServer++;
        else
          failures.push(
            `${at} mengimpor ${modul}, modul server. UI tidak membaca server. Tambahkan endpoint di Rust, lalu panggil src/api/client.ts.`,
          );
      }
    }

    // 2. Rute tidak mengimpor rute lain; berkas di akar src/app tidak mengimpor rute mana pun.
    if (rute !== undefined) {
      const lain = ruteTujuan(target);
      if (lain !== null && lain !== rute && (strict || !RUTE_SEMENTARA.has(`${file} ${spec}`)))
        failures.push(`${at} mengimpor ${spec}. Pindahkan komponen ke src/features/<slice> dan impor index.ts-nya.`);
    }

    // 3. Fitur lain hanya lewat index.ts-nya.
    if (fitur !== null) {
      const b = segmen(target, "src/features/");
      if (b !== null && b !== fitur)
        failures.push(`${at} masuk ke dalam fitur ${b} (${spec}). Impor dari "../${b}" (index.ts) saja.`);
    }

    // 4. Kontrak tidak tahu UI.
    if (file.startsWith("src/contracts/") && /^src\/(features|app|components)(\/|$)/.test(target))
      failures.push(`${at} mengimpor ${spec} dari kontrak. Pindahkan tipe bersama ke src/contracts/.`);
  }
}

function cekBaris(file: string, text: string): void {
  const fitur = file.startsWith("src/features/") && !/\.test\.tsx?$/.test(file);
  const ui = /^src\/(app|features|components)\//.test(file);
  text.split("\n").forEach((raw, i) => {
    const code = raw.replace(/\/\/.*$/, "");
    const at = `${file}:${i + 1}`;
    // 5. Fitur tidak melempar.
    if (fitur && /\bthrow\b/.test(code))
      failures.push(
        `${at} memakai throw. Kode fitur mengembalikan Result<T,E>, atau biarkan src/api/client.ts yang menangani galat.`,
      );
    // 6. Satu fetch: src/api/client.ts, yang berada di luar ketiga folder UI.
    if (ui && /\bfetch\(/.test(code))
      failures.push(`${at} memanggil fetch. Pakai apiGet/apiPost/apiStream dari src/api/client.ts.`);
  });
}

for await (const file of new Glob("src/**/*.{ts,tsx}").scan(".")) {
  const text = await Bun.file(file).text();
  cekImpor(file, text);
  cekBaris(file, text);
}

if (tipeServer > 0) console.log(`boundaries: info ${tipeServer} import type dari modul server di src/features`);
if (failures.length > 0) {
  for (const f of failures.sort()) console.error(f);
  console.error(`boundaries: ${failures.length} pelanggaran`);
  process.exit(1);
}
console.log("boundaries: ok");
