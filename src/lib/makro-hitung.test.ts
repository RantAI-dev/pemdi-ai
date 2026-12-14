import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { capaian, kategori, laju, lajuBaik } from "./makro-hitung";

// Expectations come from the oracle-generated parity cases, read only; see docs/port/differences.md D-1.
const BERKAS = new URL("../../tests/parity/makro-hitung.cases", import.meta.url);

type Kasus = { fn: string; args: unknown[]; harapan: unknown; baris: string };

const kasus: Kasus[] = readFileSync(BERKAS, "utf8")
  .split("\n")
  .filter((b) => b.trim() !== "" && !b.startsWith("#"))
  .map((baris) => {
    const pisah = baris.indexOf(" => ");
    const panggilan: { fn: string; args: unknown[] } = JSON.parse(baris.slice(0, pisah));
    return { fn: panggilan.fn, args: panggilan.args, harapan: JSON.parse(baris.slice(pisah + 4)), baris };
  });

function angka(x: unknown): number {
  if (typeof x === "number") return x;
  if (x === "NaN" || x === "Infinity" || x === "-Infinity") return Number(x);
  throw new Error(`bukan angka: ${String(x)}`);
}

function polaritas(x: unknown): "naik" | "turun" {
  if (x === "naik" || x === "turun") return x;
  throw new Error(`polaritas tidak dikenal: ${String(x)}`);
}

function jalankan(fn: string, args: unknown[]): unknown {
  switch (fn) {
    case "laju":
      return laju(angka(args[0]), angka(args[1]));
    case "lajuBaik":
      return lajuBaik(angka(args[0]), polaritas(args[1]));
    case "capaian":
      return capaian(angka(args[0]), angka(args[1]), polaritas(args[2]));
    case "kategori":
      return kategori(angka(args[0]));
    default:
      throw new Error(`fungsi tidak dikenal: ${fn}`);
  }
}

/** D-1/D-2: numbers compare by value (0 equals -0); NaN and Infinity compare as strings. */
function normal(v: unknown): unknown {
  if (typeof v !== "number") return v;
  if (!Number.isFinite(v)) return String(v);
  return v === 0 ? 0 : v;
}

test("the parity file has every oracle case", () => {
  expect(kasus.length).toBe(452);
});

for (const fn of ["laju", "lajuBaik", "capaian", "kategori"]) {
  describe(fn, () => {
    for (const k of kasus.filter((x) => x.fn === fn)) {
      test(k.baris, () => {
        expect(normal(jalankan(k.fn, k.args))).toBe(normal(k.harapan));
      });
    }
  });
}
