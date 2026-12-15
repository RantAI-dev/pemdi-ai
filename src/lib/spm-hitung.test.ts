import { describe, expect, test } from "bun:test";
import type { NilaiSpm } from "./spm";
import { capaianBidang, capaianLayanan, kategoriSpm, seriLayanan } from "./spm-hitung";

const baris = (x: Pick<NilaiSpm, "jenis" | "nilai"> & Partial<NilaiSpm>): NilaiSpm => ({
  layanan: "dasar",
  bidang: "pendidikan",
  tahun: 2025,
  satuan: "orang",
  wilayah: "tubaba",
  sumber: "laporan",
  halaman: null,
  lokasi: "",
  kutipan: "",
  catatan: null,
  terverifikasi: true,
  ...x,
});

describe("capaianLayanan", () => {
  test("only sasaran: no capaian", () => {
    expect(capaianLayanan([baris({ jenis: "sasaran", nilai: 100 })], "dasar", 2025)).toStrictEqual({
      sasaran: 100,
      terlayani: undefined,
      capaian: undefined,
    });
  });

  test("only terlayani: no capaian", () => {
    expect(capaianLayanan([baris({ jenis: "terlayani", nilai: 50 })], "dasar", 2025)).toStrictEqual({
      sasaran: undefined,
      terlayani: 50,
      capaian: undefined,
    });
  });

  test("sasaran and terlayani: terlayani / sasaran x 100", () => {
    const nilai = [baris({ jenis: "sasaran", nilai: 200 }), baris({ jenis: "terlayani", nilai: 150 })];
    expect(capaianLayanan(nilai, "dasar", 2025)).toStrictEqual({ sasaran: 200, terlayani: 150, capaian: 75 });
  });

  test("sasaran 0: no capaian", () => {
    const nilai = [baris({ jenis: "sasaran", nilai: 0 }), baris({ jenis: "terlayani", nilai: 10 })];
    expect(capaianLayanan(nilai, "dasar", 2025)).toStrictEqual({ sasaran: 0, terlayani: 10, capaian: undefined });
  });

  test("negative sasaran: no capaian", () => {
    const nilai = [baris({ jenis: "sasaran", nilai: -10 }), baris({ jenis: "terlayani", nilai: 5 })];
    expect(capaianLayanan(nilai, "dasar", 2025)).toStrictEqual({ sasaran: -10, terlayani: 5, capaian: undefined });
  });

  test("several reported capaian rows are averaged and win over terlayani / sasaran", () => {
    const nilai = [
      baris({ jenis: "sasaran", nilai: 200 }),
      baris({ jenis: "terlayani", nilai: 150 }),
      baris({ jenis: "capaian", nilai: 80 }),
      baris({ jenis: "capaian", nilai: 90 }),
      baris({ jenis: "capaian", nilai: 100 }),
    ];
    expect(capaianLayanan(nilai, "dasar", 2025)).toStrictEqual({ sasaran: 200, terlayani: 150, capaian: 90 });
  });

  test("the first sasaran row is used when there are two", () => {
    const nilai = [
      baris({ jenis: "sasaran", nilai: 50 }),
      baris({ jenis: "sasaran", nilai: 200 }),
      baris({ jenis: "terlayani", nilai: 25 }),
    ];
    expect(capaianLayanan(nilai, "dasar", 2025).capaian).toBe(50);
  });

  test("tubaba rows win over lampung rows", () => {
    const nilai = [
      baris({ jenis: "capaian", nilai: 70, wilayah: "lampung" }),
      baris({ jenis: "capaian", nilai: 95 }),
    ];
    expect(capaianLayanan(nilai, "dasar", 2025).capaian).toBe(95);
  });

  test("without tubaba rows every wilayah is used", () => {
    const nilai = [
      baris({ jenis: "sasaran", nilai: 40, wilayah: "lampung" }),
      baris({ jenis: "terlayani", nilai: 30, wilayah: "lampung" }),
    ];
    expect(capaianLayanan(nilai, "dasar", 2025)).toStrictEqual({ sasaran: 40, terlayani: 30, capaian: 75 });
  });

  test("rows of another layanan or tahun are ignored", () => {
    const nilai = [
      baris({ jenis: "capaian", nilai: 10, tahun: 2024 }),
      baris({ jenis: "capaian", nilai: 20, layanan: "lain" }),
    ];
    expect(capaianLayanan(nilai, "dasar", 2025)).toStrictEqual({
      sasaran: undefined,
      terlayani: undefined,
      capaian: undefined,
    });
  });
});

describe("capaianBidang", () => {
  const layanan = [
    baris({ jenis: "capaian", nilai: 80, layanan: "a" }),
    baris({ jenis: "capaian", nilai: 100, layanan: "b" }),
    baris({ jenis: "sasaran", nilai: 10, layanan: "c" }),
  ];

  test("a reported tubaba indeks row is used as is", () => {
    const nilai = [...layanan, baris({ jenis: "indeks", nilai: 87.5, layanan: null })];
    expect(capaianBidang(nilai, "pendidikan", 2025)).toBe(87.5);
  });

  test("a lampung indeks row is ignored", () => {
    const nilai = [...layanan, baris({ jenis: "indeks", nilai: 50, layanan: null, wilayah: "lampung" })];
    expect(capaianBidang(nilai, "pendidikan", 2025)).toBe(90);
  });

  test("without an indeks row: mean of layanan that have a capaian", () => {
    expect(capaianBidang(layanan, "pendidikan", 2025)).toBe(90);
  });

  test("an indeks row of another tahun is ignored", () => {
    const nilai = [...layanan, baris({ jenis: "indeks", nilai: 50, layanan: null, tahun: 2024 })];
    expect(capaianBidang(nilai, "pendidikan", 2025)).toBe(90);
  });

  test("no layanan with a capaian: null", () => {
    expect(capaianBidang([baris({ jenis: "sasaran", nilai: 10 })], "pendidikan", 2025)).toBeNull();
    expect(capaianBidang(layanan, "kesehatan", 2025)).toBeNull();
  });
});

describe("kategoriSpm", () => {
  test.each([
    [89.999, "Belum tuntas"],
    [90, "Hampir tuntas"],
    [99.999, "Hampir tuntas"],
    [100, "Tuntas"],
  ] as const)("%p is %p", (persen, harapan) => {
    expect(kategoriSpm(persen)).toBe(harapan);
  });
});

describe("seriLayanan", () => {
  test("years ascending, one point per year, capaian null when it cannot be computed", () => {
    const nilai = [
      baris({ jenis: "capaian", nilai: 90, tahun: 2025 }),
      baris({ jenis: "capaian", nilai: 70, tahun: 2025 }),
      baris({ jenis: "sasaran", nilai: 100, tahun: 2023 }),
      baris({ jenis: "terlayani", nilai: 60, tahun: 2023 }),
      baris({ jenis: "sasaran", nilai: 10, tahun: 2024 }),
      baris({ jenis: "capaian", nilai: 5, tahun: 2026, wilayah: "lampung" }),
      baris({ jenis: "capaian", nilai: 5, tahun: 2027, layanan: "lain" }),
    ];
    expect(seriLayanan(nilai, "dasar")).toStrictEqual([
      { tahun: 2023, capaian: 60, sasaran: 100, terlayani: 60 },
      { tahun: 2024, capaian: null, sasaran: 10, terlayani: undefined },
      { tahun: 2025, capaian: 80, sasaran: undefined, terlayani: undefined },
    ]);
  });

  test("another wilayah", () => {
    const nilai = [baris({ jenis: "capaian", nilai: 5, tahun: 2026, wilayah: "lampung" })];
    expect(seriLayanan(nilai, "dasar", "lampung")).toStrictEqual([
      { tahun: 2026, capaian: 5, sasaran: undefined, terlayani: undefined },
    ]);
  });

  test("no rows: empty", () => {
    expect(seriLayanan([], "dasar")).toStrictEqual([]);
  });
});
