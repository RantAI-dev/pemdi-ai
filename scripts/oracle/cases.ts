/**
 * Writes tests/parity/<module>.cases: generated inputs run through the oracle. Never edit a case
 * file by hand. A fixed seed keeps the file stable; pass another seed for unseen cases at review.
 *
 *   bun scripts/oracle/cases.ts <module> [seed] [out]
 */
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { kasusKebutuhan } from "./kasus-kebutuhan";
import { kasusKerangka } from "./kasus-kerangka";

const mod = process.argv[2] ?? "";
const seed = Number(process.argv[3] ?? 1);
const out = process.argv[4] ?? `tests/parity/${mod}.cases`;

let s = seed >>> 0 || 1;
const rnd = () => {
  s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
  return s / 2 ** 32;
};
const pick = <T>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)] as T;
const n = () => Math.round((rnd() * 400 - 100) * 1000) / 1000;

// Edge values from the "what differs" list: zero, negative zero, thresholds, ties, large, tiny.
const EDGE = [0, -0, 1, -1, 0.5, -0.5, 50.9999, 51, 65.99, 66, 75.999, 76, 90.99, 91, 100, 1e15, -1e15, 1e-12];

const GEN: Record<string, () => { fn: string; args: unknown[] }[]> = {
  kebutuhan: () => kasusKebutuhan(rnd),
  kerangka: () => kasusKerangka(rnd),
  "makro-hitung": () => {
    const rows: { fn: string; args: unknown[] }[] = [];
    for (const a of EDGE) for (const b of [0, 1, -1, 100, 0.001]) rows.push({ fn: "laju", args: [a, b] });
    for (const a of EDGE) for (const p of ["naik", "turun"]) rows.push({ fn: "lajuBaik", args: [a, p] });
    for (const a of EDGE) for (const t of [0, 100, -50]) for (const p of ["naik", "turun"]) rows.push({ fn: "capaian", args: [a, t, p] });
    for (const a of EDGE) rows.push({ fn: "kategori", args: [a] });
    for (let i = 0; i < 200; i++) {
      const fn = pick(["laju", "lajuBaik", "capaian", "kategori"]);
      const p = pick(["naik", "turun"]);
      rows.push({ fn, args: fn === "laju" ? [n(), n()] : fn === "lajuBaik" ? [n(), p] : fn === "capaian" ? [n(), n(), p] : [n()] });
    }
    return rows;
  },
  pemdi: () => {
    const rows: { fn: string; args: unknown[] }[] = [];
    // Tabel 4 band edges, just below, the float drifts the TS tests pin, and values outside 1-5.
    const PITA = [
      1, 1.4999, 1.5, 2.4999, 2.5, 3.4999, 3.5, 3.9999, 4, 4.9999, 5, 0.9999, 5.0001, 1.4999999999999998,
      1.5000000000000002, 3.4999999999999996, 5.000000000000001, 0, -0, -1, 6, 10, 1e15, -1e15, 1e-12,
    ];
    const semua = (f: (i: number) => number) => Array.from({ length: 20 }, (_, i) => ({ indikator: i + 1, nilai: f(i) }));
    const hitung = (ns: { indikator: number; nilai: number }[]) => rows.push({ fn: "hitungIndeks", args: [ns] });
    const ASPEK_IND = [[1, 2], [3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14], [15, 16, 17, 18], [19, 20]];

    rows.push({ fn: "kerangka", args: [] });
    for (let i = -1; i <= 20; i++) rows.push({ fn: "kriteria", args: [i] });
    for (const v of PITA) rows.push({ fn: "predikat", args: [v] });
    for (let i = 0; i < 40; i++) rows.push({ fn: "predikat", args: [Math.round(rnd() * 60000) / 10000] });

    // All 20 scored: one value everywhere, mixed values, and every band edge.
    for (const v of PITA) hitung(semua(() => v));
    hitung(semua((i) => (i % 5) + 1));
    hitung(semua((i) => 5 - (i % 5)));
    // Nothing, one indicator, one whole aspect, one aspect missing one indicator.
    hitung([]);
    for (let no = 1; no <= 20; no++) hitung([{ indikator: no, nilai: pick([1, 2.5, 3, 4.75, 5]) }]);
    for (const ind of ASPEK_IND) {
      hitung(ind.map((no) => ({ indikator: no, nilai: pick([1, 2, 3, 4, 5]) })));
      hitung(semua((i) => (i % 5) + 1).filter((x) => x.indikator !== ind[ind.length - 1]));
    }
    // Unknown indicators count in terisi; a repeated indicator keeps its last value.
    for (const u of [0, 21, 99, 1000]) {
      hitung([{ indikator: u, nilai: 5 }]);
      hitung([...semua(() => 3), { indikator: u, nilai: 1 }]);
    }
    hitung([...semua((i) => (i % 5) + 1), { indikator: 1, nilai: 5 }]);
    hitung([{ indikator: 7, nilai: 1 }, { indikator: 7, nilai: 4 }, { indikator: 19, nilai: 2 }, { indikator: 7, nilai: 2 }]);

    // Random subsets, in random order, with grid, decimal, edge and out-of-range values.
    const val = () => pick([1, 2, 3, 4, 5, 1.5, 2.5, 3.5, 4.5, Math.round((1 + rnd() * 4) * 10000) / 10000, pick(PITA)]);
    for (let i = 0; i < 260; i++) {
      const lengkap = rnd() < 0.35;
      const ns = semua(val).filter(() => lengkap || rnd() < 0.6);
      if (rnd() < 0.15) ns.push({ indikator: pick([0, 21, 50]), nilai: val() });
      if (rnd() < 0.15) ns.push({ indikator: 1 + Math.floor(rnd() * 20), nilai: val() });
      for (let j = ns.length - 1; j > 0; j--) {
        const k = Math.floor(rnd() * (j + 1));
        [ns[j], ns[k]] = [ns[k] as (typeof ns)[number], ns[j] as (typeof ns)[number]];
      }
      hitung(ns);
    }
    return rows;
  },
  "spm-hitung": () => {
    const rows: { fn: string; args: unknown[] }[] = [];
    const BIDANG: Record<string, string> = { a: "x", b: "x", c: "y" };
    // Whole NilaiSpm rows; only layanan, bidang, tahun, jenis, nilai and wilayah are read.
    const r = (jenis: string, nilai: number, o: Record<string, unknown> = {}) => ({
      layanan: "a", bidang: "x", tahun: 2024, jenis, nilai, satuan: "%", wilayah: "tubaba",
      sumber: "s", halaman: null, lokasi: "", kutipan: "", catatan: null, terverifikasi: true, ...o,
    });
    const both = (rs: unknown[]) => {
      rows.push({ fn: "capaianLayanan", args: [rs, "a", 2024] });
      rows.push({ fn: "seriLayanan", args: [rs, "a"] });
    };
    // Rows for other layanan, years and wilayah that the filters must drop.
    const noise = () => [r("sasaran", n(), { layanan: "b" }), r("capaian", n(), { tahun: 2023 }), r("terlayani", n(), { wilayah: "lampung" })];

    // Sasaran zero or negative: no capaian from terlayani/sasaran.
    for (const s of [0, -0, -1, -50, -0.001]) for (const t of [0, 10, -3, 100, 55.5]) rows.push({ fn: "capaianLayanan", args: [[r("sasaran", s), r("terlayani", t)], "a", 2024] });
    for (const s of [0, -7]) both([r("terlayani", 40), r("sasaran", s), ...noise()]);
    // Several capaian rows: the reported average wins over terlayani/sasaran.
    for (const k of [2, 3, 4, 5]) for (let i = 0; i < 5; i++) {
      const rep = Array.from({ length: k }, (_, j) => r("capaian", i === 0 ? [0.1, 0.2, 0.7, 0.3, 0.6][j] ?? 0 : n()));
      both([r("sasaran", 100), ...rep, r("terlayani", 80), ...noise()]);
    }
    // One field at a time, zero/one/three capaian rows, first sasaran wins, empty input.
    both([r("sasaran", 120)]);
    both([r("terlayani", 60)]);
    both([r("sasaran", 120), r("terlayani", 60)]);
    both([r("terlayani", 1e308), r("sasaran", 1e-308)]);
    both([r("sasaran", 50), r("sasaran", 100), r("terlayani", 25), r("terlayani", 99)]);
    both([r("capaian", 87.5)]);
    both([r("capaian", 1e308), r("capaian", 1e308)]);
    both([r("capaian", 70), r("capaian", 80), r("capaian", 95), r("indeks", 10)]);
    both([]);
    both(noise());
    // Wilayah: tubaba is preferred; lampung only when tubaba has nothing.
    both([r("sasaran", 100, { wilayah: "lampung" }), r("terlayani", 90, { wilayah: "lampung" })]);
    both([r("sasaran", 100, { wilayah: "lampung" }), r("terlayani", 90), r("capaian", 70, { wilayah: "lampung" })]);
    both([r("capaian", 60, { wilayah: "lampung" }), r("capaian", 80)]);
    for (const w of ["tubaba", "lampung"]) {
      const rs = [r("capaian", 50, { wilayah: "lampung" }), r("sasaran", 10, { tahun: 2025 }), r("capaian", 75, { tahun: 2023 }), r("terlayani", 9, { tahun: 2025, wilayah: "lampung" }), r("capaian", 90, { tahun: 2023 })];
      rows.push({ fn: "seriLayanan", args: [rs, "a", w] });
    }
    // Years out of order and repeated.
    for (const ys of [[2025, 2023, 2024, 2023], [2024, 2024], [2026, 2019]]) rows.push({ fn: "seriLayanan", args: [ys.map((y) => r("capaian", n(), { tahun: y })), "a"] });

    // Bidang: a reported tubaba indeks wins; else the average over layanan in first-seen order.
    const bid = (rs: unknown[], b = "x", t = 2024) => rows.push({ fn: "capaianBidang", args: [rs, b, t] });
    bid([r("capaian", 70), r("indeks", 88, { layanan: null }), r("indeks", 99, { layanan: null })]);
    bid([r("capaian", 70), r("indeks", 88, { layanan: null, wilayah: "lampung" })]);
    bid([r("capaian", 70), r("indeks", 88)]);
    bid([r("capaian", 70), r("indeks", 88, { layanan: null, tahun: 2023 })]);
    bid([r("capaian", 0.1, { layanan: "b" }), r("capaian", 0.2), r("capaian", 0.3, { layanan: "d" }), r("capaian", 0.7, { layanan: "b" })]);
    bid([r("capaian", 0.3, { layanan: "d" }), r("capaian", 0.2), r("capaian", 0.1, { layanan: "b" })]);
    bid([r("sasaran", 100), r("terlayani", 80), r("capaian", 60, { layanan: "b", wilayah: "lampung" })]);
    bid([r("sasaran", 100, { layanan: "b" }), r("capaian", 60, { layanan: "b", bidang: "y" })]);
    bid([r("sasaran", 0), r("terlayani", 5)]);
    bid([r("capaian", 70, { tahun: 2023 })]);
    bid([]);
    bid([r("capaian", 70)], "y");

    // Category bands.
    for (const p of [89.9999, 90, 99.9999, 100, 100.0001, 89.99999999999999, 0, -0, -1, 1e15, -1e15, 1e-12]) rows.push({ fn: "kategoriSpm", args: [p] });

    // Random rows.
    const val = () => pick([n(), n(), n(), 0, -5, 100, 0.1, 0.2]);
    for (let i = 0; i < 260; i++) {
      const rs = Array.from({ length: Math.floor(rnd() * 12) }, () => {
        const layanan = pick(["a", "b", "c", null]);
        const bidang = rnd() < 0.85 ? (layanan === null ? pick(["x", "y"]) : (BIDANG[layanan] ?? null)) : pick(["x", "y", null]);
        return r(pick(["sasaran", "terlayani", "capaian", "indeks"]), val(), { layanan, bidang, tahun: pick([2023, 2024, 2025]), wilayah: pick(["tubaba", "tubaba", "lampung"]) });
      });
      const fn = pick(["capaianLayanan", "capaianBidang", "kategoriSpm", "seriLayanan"]);
      const tahun = pick([2023, 2024, 2025, 2022]);
      if (fn === "capaianLayanan") rows.push({ fn, args: [rs, pick(["a", "b", "c", "z"]), tahun] });
      else if (fn === "capaianBidang") rows.push({ fn, args: [rs, pick(["x", "y", "z"]), tahun] });
      else if (fn === "kategoriSpm") rows.push({ fn, args: [pick([n(), 85 + rnd() * 20])] });
      else rows.push({ fn, args: rnd() < 0.5 ? [rs, pick(["a", "b", "c"])] : [rs, pick(["a", "b", "c"]), pick(["tubaba", "lampung"])] });
    }
    return rows;
  },
};

const gen = GEN[mod];
if (!gen) {
  console.error(`cases: no generator for "${mod}". Known: ${Object.keys(GEN).join(", ")}`);
  process.exit(2);
}
const input = gen().map((r) => JSON.stringify(r)).join("\n");
const p = spawnSync("bun", ["scripts/oracle/run.ts", mod], { input, encoding: "utf8" });
if (p.status !== 0) {
  console.error(p.stderr);
  process.exit(p.status ?? 1);
}
const header = `# Generated by: bun scripts/oracle/cases.ts ${mod} ${seed}\n# Do not edit by hand.\n`;
writeFileSync(out, header + p.stdout);
console.log(`cases: wrote ${out}`);
