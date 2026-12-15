import { describe, expect, test } from "bun:test";
import { hitungIndeks, indikatorUntukKode, type Nilai, predikat } from "./pemdi";

// 1, 2, 3, 4, 5, 1, 2, ... so every aspect mixes values.
const SEMUA: Nilai[] = Array.from({ length: 20 }, (_, i) => ({ indikator: i + 1, nilai: (i % 5) + 1 }));
const ASPEK_DATA: Nilai[] = [
  { indikator: 5, nilai: 4 },
  { indikator: 6, nilai: 2 },
  { indikator: 7, nilai: 3 },
  { indikator: 8, nilai: 5 },
];

/** [no, indeks, sementara, terisi, jumlah] per aspect. */
const ringkas = (r: ReturnType<typeof hitungIndeks>) => r.aspek.map((a) => [a.no, a.indeks, a.sementara, a.terisi, a.jumlah]);

describe("hitungIndeks", () => {
  test("all 20 indicators scored", () => {
    const r = hitungIndeks(SEMUA);
    expect(r.indeks).toBe(3.34);
    expect(r.sementara).toBe(3.34);
    expect(r.terisi).toBe(20);
    expect(r.jumlah).toBe(20);
    expect(ringkas(r)).toEqual([
      [1, 1.5000000000000002, 1.5000000000000002, 2, 2],
      [2, 3.5, 3.5, 2, 2],
      [3, 3.066666666666667, 3.066666666666667, 4, 4],
      [4, 3.1333333333333337, 3.1333333333333337, 4, 4],
      [5, 3.5, 3.5, 2, 2],
      [6, 2.733333333333334, 2.733333333333334, 4, 4],
      [7, 4.6, 4.6, 2, 2],
    ]);
    expect(r.aspek[2]).toMatchObject({ nama: "Data", bobot: 0.15 });
  });

  test("nothing scored", () => {
    const r = hitungIndeks([]);
    expect(r.indeks).toBeNull();
    expect(r.sementara).toBeNull();
    expect(r.terisi).toBe(0);
    expect(ringkas(r)).toEqual([
      [1, null, null, 0, 2],
      [2, null, null, 0, 2],
      [3, null, null, 0, 4],
      [4, null, null, 0, 4],
      [5, null, null, 0, 2],
      [6, null, null, 0, 4],
      [7, null, null, 0, 2],
    ]);
  });

  test("one aspect complete, the others empty: no indeks, sementara from that aspect", () => {
    const r = hitungIndeks(ASPEK_DATA);
    expect(r.indeks).toBeNull();
    expect(r.sementara).toBe(3.666666666666667);
    expect(r.terisi).toBe(4);
    expect(ringkas(r)[2]).toEqual([3, 3.666666666666667, 3.666666666666667, 4, 4]);
    expect(ringkas(r).filter((a) => a[0] !== 3).every((a) => a[1] === null && a[2] === null)).toBe(true);
  });

  test("an incomplete aspect has a sementara but no indeks, and sementara is weighted by aspect", () => {
    const r = hitungIndeks([...ASPEK_DATA, { indikator: 19, nilai: 1 }]);
    expect(r.indeks).toBeNull();
    // (0.15 x 3.667 + 0.25 x 1) / 0.40
    expect(r.sementara).toBe(2);
    expect(ringkas(r)[6]).toEqual([7, null, 1, 1, 2]);
  });

  test("a single indicator", () => {
    const r = hitungIndeks([{ indikator: 20, nilai: 3 }]);
    expect(r.indeks).toBeNull();
    expect(r.sementara).toBe(3);
    expect(r.terisi).toBe(1);
    expect(ringkas(r)[6]).toEqual([7, null, 3, 1, 2]);
  });

  test("every indicator at 1", () => {
    const r = hitungIndeks(SEMUA.map((n) => ({ ...n, nilai: 1 })));
    expect(r.indeks).toBe(1);
    expect(r.sementara).toBe(1);
    expect(r.aspek.every((a) => a.indeks === 1)).toBe(true);
  });

  test("every indicator at 5: aspect 6 drifts above 5 in floating point", () => {
    const r = hitungIndeks(SEMUA.map((n) => ({ ...n, nilai: 5 })));
    expect(r.indeks).toBe(5);
    expect(r.sementara).toBe(5);
    expect(r.aspek.map((a) => a.indeks)).toEqual([5, 5, 5, 5, 5, 5.000000000000001, 5]);
  });

  test("a repeated indicator: the last value wins", () => {
    const r = hitungIndeks([...SEMUA, { indikator: 1, nilai: 5 }]);
    expect(r.terisi).toBe(20);
    expect(r.indeks).toBe(3.54);
    // (0.05 x 5 + 0.05 x 2) / 0.1 is 3.5 on paper, just below it in floating point.
    expect(r.aspek[0].indeks).toBe(3.4999999999999996);
    expect(predikat(r.aspek[0].indeks ?? 0).level).toBe(3);
  });

  test("an unknown indicator counts in terisi but scores nothing", () => {
    const r = hitungIndeks([{ indikator: 99, nilai: 5 }]);
    expect(r.terisi).toBe(1);
    expect(r.indeks).toBeNull();
    expect(r.sementara).toBeNull();
  });
});

describe("predikat", () => {
  test.each([
    [0.9999, 1, "Kurang"],
    [1, 1, "Kurang"],
    [1.4999, 1, "Kurang"],
    [1.5, 2, "Cukup"],
    [2.5, 3, "Baik"],
    [3.5, 4, "Sangat Baik"],
    [4, 5, "Memuaskan"],
    [5, 5, "Memuaskan"],
    [5.0001, 5, "Memuaskan"],
  ] as const)("%p is level %p", (nilai, level, nama) => {
    expect(predikat(nilai)).toMatchObject({ level, nama });
  });
});

describe("indikatorUntukKode", () => {
  // One code per pattern in KODE_INDIKATOR, in order.
  test.each([
    ["t1_3", [18]],
    ["t1_1", [17]],
    ["t2_1", [15]],
    ["t3_2", [17]],
    ["t3_1", [16]],
    ["t4_1", [19]],
    ["t4_4", [19, 20]],
    ["t4_2", [20]],
    ["kes_1_1", [18, 5]],
    ["kes_2_1", [17]],
    ["ling_1_1", [16]],
    ["ling_2_1", [6]],
    ["pub_1_1", [16]],
    ["pub_2_1", [15]],
    ["pub_3_1", [16]],
    ["pub_4_1", [17, 20]],
    ["d1_1", [14]],
    ["d2_1", [13]],
    ["d3_2", [8]],
    ["d3_3", [9, 12]],
    ["d3_4", [12, 8]],
    ["d3_1", [12, 10]],
    ["d4_1", [18]],
    ["d4_4", [5, 6, 7]],
    ["d4_2", [5]],
    ["b1_1", [1]],
    ["b2_1", [1]],
    ["b3_1", [5, 7]],
    ["k1_1", [3]],
    ["k2_1", [2]],
    ["k3_1", [8]],
    ["k3_2", [10]],
    ["k4_1", [2]],
    ["o1_1", [15]],
    ["o2_2", [19]],
    ["o2_4", [2, 19]],
    ["o2_1", [2]],
    ["o3_1", [4]],
  ])("%s", (kode, harapan) => {
    expect(indikatorUntukKode(kode)).toEqual(harapan);
  });

  test("the other prefixes of the shared kes|dik|eko pattern", () => {
    expect(indikatorUntukKode("dik_1_2")).toEqual([18, 5]);
    expect(indikatorUntukKode("eko_2_3")).toEqual([17]);
  });

  test("an exact pattern does not match a longer number", () => {
    expect(indikatorUntukKode("t1_30")).toEqual([17]);
    expect(indikatorUntukKode("d3_20")).toEqual([12, 10]);
  });

  test("an unknown code maps to nothing", () => {
    expect(indikatorUntukKode("x9_1")).toEqual([]);
    expect(indikatorUntukKode("")).toEqual([]);
  });
});
