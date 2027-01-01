/**
 * The functions the oracle can run: the OLD TypeScript implementation is the specification for
 * the Rust port (docs/port/README.md). One entry per ported module; each maps a function name to a
 * call taking JSON arguments and returning a JSON value.
 */
import { KEBUTUHAN, KEBUTUHAN_BY_ID } from "../../src/data/kebutuhan";
import { ASPEK, hitungIndeks, INDIKATOR, KRITERIA, type Nilai, PREDIKAT, predikat } from "../../src/data/pemdi";
import { capaian, kategori, laju, lajuBaik } from "../../src/lib/makro-hitung";
import type { NilaiSpm } from "../../src/lib/spm";
import { capaianBidang, capaianLayanan, kategoriSpm, seriLayanan } from "../../src/lib/spm-hitung";

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
export type Call = (args: Json[]) => Json;

const num = (v: Json | undefined): number => (typeof v === "number" ? v : Number.NaN);
const pol = (v: Json | undefined): "naik" | "turun" => (v === "turun" ? "turun" : "naik");
const str = (v: Json | undefined): string => (typeof v === "string" ? v : "");
// The generator writes whole NilaiSpm rows, so the array is passed through as is.
const spm = (v: Json | undefined): NilaiSpm[] => (Array.isArray(v) ? (v as unknown as NilaiSpm[]) : []);
// A missing third argument must stay undefined so seriLayanan's default ("tubaba") applies.
// The generator writes whole {indikator, nilai} rows, so the array is passed through as is.
const nilai = (v: Json | undefined): Nilai[] => (Array.isArray(v) ? (v as unknown as Nilai[]) : []);
const wil = (v: Json | undefined): NilaiSpm["wilayah"] | undefined => (v === "lampung" || v === "tubaba" ? v : undefined);

export const MODULES: Record<string, Record<string, Call>> = {
  kebutuhan: {
    // One catalogue row by position, so order and length are compared too; null past either end.
    daftar: (a) => {
      const k = KEBUTUHAN[num(a[0])];
      return k ? { ...k, kata: { source: k.kata.source, flags: k.kata.flags } } : null;
    },
    cocok: (a) => KEBUTUHAN_BY_ID.get(str(a[0]))?.kata.test(str(a[1])) ?? null,
  },
  "makro-hitung": {
    laju: (a) => laju(num(a[0]), num(a[1])),
    lajuBaik: (a) => lajuBaik(num(a[0]), pol(a[1])),
    capaian: (a) => capaian(num(a[0]), num(a[1]), pol(a[2])),
    kategori: (a) => kategori(num(a[0])),
  },
  pemdi: {
    hitungIndeks: (a) => hitungIndeks(nilai(a[0])),
    predikat: (a) => predikat(num(a[0])),
    // The tables themselves, so a drift between data.rs and the TS source shows as a case.
    kerangka: () => ({ aspek: ASPEK, indikator: INDIKATOR, predikat: PREDIKAT }),
    kriteria: (a) => KRITERIA[num(a[0])] ?? null,
  },
  "spm-hitung": {
    capaianLayanan: (a) => capaianLayanan(spm(a[0]), str(a[1]), num(a[2])),
    capaianBidang: (a) => capaianBidang(spm(a[0]), str(a[1]), num(a[2])),
    kategoriSpm: (a) => kategoriSpm(num(a[0])),
    seriLayanan: (a) => seriLayanan(spm(a[0]), str(a[1]), wil(a[2])),
  },
};
