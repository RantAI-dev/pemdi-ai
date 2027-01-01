import { expect, test } from "bun:test";
import { angka, bertanda, desimal, kosong, laju, persen, persenPecahan, persenTetap, poin, potong, ukuranByte, ukuranKb } from "./format";

// Nilai harapan disalin dari keluaran fungsi lama sebelum digabung (FE-7), bukan dari penalaran.
// Baris yang tampak aneh ("-0,00", "+0,00%") memang yang tampil di layar.
const KASUS: [string, string, string][] = [
  ["desimal(4.8, 2)", desimal(4.8, 2), "4,80"],
  ["desimal(null)", desimal(null), "–"],
  ["desimal(undefined)", desimal(undefined), "–"],
  ["desimal(NaN)", desimal(Number.NaN), "–"],
  ["desimal(Infinity)", desimal(Number.POSITIVE_INFINITY), "∞"],
  ["desimal(-4.8)", desimal(-4.8), "-4,80"],
  ["desimal(-0.001)", desimal(-0.001), "-0,00"],
  ["desimal(1.005)", desimal(1.005), "1,01"],
  ["desimal(3.4999999999999996)", desimal(3.4999999999999996), "3,50"],
  ["desimal(2.5, 0)", desimal(2.5, 0), "3"],
  ["desimal(1234.5, 3)", desimal(1234.5, 3), "1.234,500"],
  ["angka(1234567)", angka(1234567), "1.234.567"],
  ["angka(12.5)", angka(12.5), "12,5"],
  ["angka(1.23456, 3)", angka(1.23456, 3), "1,235"],
  ["angka(-0)", angka(-0), "-0"],
  ["angka(null)", angka(null), "–"],
  ["persen(96.59)", persen(96.59), "96,59%"],
  ["persen(100)", persen(100), "100%"],
  ["persen(99.999)", persen(99.999), "100,00%"],
  ["persen(null)", persen(null), "–"],
  ["persenTetap(100)", persenTetap(100), "100,00%"],
  ["persenTetap(100, 1)", persenTetap(100, 1), "100,0%"],
  ["persenTetap(100, 0)", persenTetap(100, 0), "100%"],
  ["persenTetap(null)", persenTetap(null), "–"],
  ["persenPecahan(0.9659, 0)", persenPecahan(0.9659, 0), "97%"],
  ["persenPecahan(1, 1)", persenPecahan(1, 1), "100,0%"],
  ["persenPecahan(null)", persenPecahan(null), "–"],
  ["bertanda(4.8)", bertanda(4.8), "+4,80"],
  ["bertanda(-4.8)", bertanda(-4.8), "−4,80"],
  ["bertanda(0)", bertanda(0), "±0,00"],
  ["laju(2.345)", laju(2.345), "+2,35%"],
  ["laju(-4.8)", laju(-4.8), "−4,80%"],
  ["laju(0)", laju(0), "±0,00%"],
  ["laju(0.001)", laju(0.001), "+0,00%"],
  ["laju(null)", laju(null), "–"],
  ["poin(-1.2)", poin(-1.2), "−1,20 poin"],
  ["poin(null)", poin(null), "–"],
  ["ukuranKb(null)", ukuranKb(null), "–"],
  ["ukuranKb(512)", ukuranKb(512), "512 KB"],
  ["ukuranKb(1023)", ukuranKb(1023), "1023 KB"],
  ["ukuranKb(2048)", ukuranKb(2048), "2 MB"],
  ["ukuranKb(2500)", ukuranKb(2500), "2,4 MB"],
  ["ukuranKb(1536000)", ukuranKb(1536000), "1.500 MB"],
  ["ukuranByte(512)", ukuranByte(512), "512 B"],
  ["ukuranByte(2048)", ukuranByte(2048), "2 KB"],
  ["ukuranByte(1500000)", ukuranByte(1500000), "1.4 MB"],
  ["ukuranByte(2097152)", ukuranByte(2097152), "2.0 MB"],
  ["potong(panjang, 18)", potong("Pelayanan Pencegahan dan Kesiapsiagaan", 18), "Pelayanan Pencega…"],
  ["potong(pas, 5)", potong("tepat", 5), "tepat"],
  ["kosong()", kosong(), "\u2013"],
];

test.each(KASUS)("%s", (_nama, hasil, harapan) => {
  expect(hasil).toBe(harapan);
});

test("tanda minus bertanda() adalah U+2212, bukan hyphen", () => {
  expect(bertanda(-1).codePointAt(0)).toBe(0x2212);
});
