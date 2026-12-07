import { describe, expect, test } from "bun:test";
import { chartOf } from "./tanya-grafik";

const tahunan = (tahun: unknown[]) => tahun.map((t, i) => ({ tahun: t, jumlah: 100 + i }));

describe("chartOf", () => {
  test("1: tahun, jumlah draws a line", () => {
    const g = chartOf({ columns: ["tahun", "jumlah"], rows: tahunan(["2021", "2022", "2023"]) });
    expect(g?.labels).toEqual(["2021", "2022", "2023"]);
    expect(g?.time).toBe(true);
    expect(g?.name).toBe("jumlah");
  });

  test("2: kabupaten, tahun, jumlah with unique years labels by year", () => {
    const rows = ["2021", "2022", "2023"].map((t, i) => ({ kabupaten: "Tulang Bawang Barat", tahun: t, jumlah: 100 + i }));
    const g = chartOf({ columns: ["kabupaten", "tahun", "jumlah"], rows });
    expect(g?.labels).toEqual(["2021", "2022", "2023"]);
    expect(g?.time).toBe(true);
  });

  test("3: one year, two kabupaten stays a bar labelled by kabupaten", () => {
    const rows = [
      { kabupaten: "Tulang Bawang Barat", tahun: "2023", jumlah: 1 },
      { kabupaten: "Tulang Bawang", tahun: "2023", jumlah: 2 },
    ];
    const g = chartOf({ columns: ["kabupaten", "tahun", "jumlah"], rows });
    expect(g?.labels).toEqual(["Tulang Bawang Barat", "Tulang Bawang"]);
    expect(g?.time).toBe(false);
  });

  test("4: a trailing Jumlah row keeps the line", () => {
    const g = chartOf({ columns: ["tahun", "jumlah"], rows: tahunan(["2021", "2022", "2023", "Jumlah"]) });
    expect(g?.time).toBe(true);
  });

  test("5: too few rows, too many rows or one column gives null", () => {
    expect(chartOf({ columns: ["tahun", "jumlah"], rows: tahunan(["2021"]) })).toBeNull();
    expect(chartOf({ columns: ["tahun", "jumlah"], rows: tahunan(Array.from({ length: 41 }, (_, i) => String(1980 + i))) })).toBeNull();
    expect(chartOf({ columns: ["jumlah"], rows: [{ jumlah: 1 }, { jumlah: 2 }] })).toBeNull();
  });

  test("6: a null year does not throw and is not a line", () => {
    const rows = [
      { kabupaten: "A", tahun: "2021", jumlah: 1 },
      { kabupaten: "B", tahun: null, jumlah: 2 },
      { kabupaten: "C", tahun: "2023", jumlah: 3 },
    ];
    const g = chartOf({ columns: ["kabupaten", "tahun", "jumlah"], rows });
    expect(g?.time).toBe(false);
  });

  test("7: numeric years become string labels", () => {
    const g = chartOf({ columns: ["tahun", "jumlah"], rows: tahunan([2021, 2022, 2023]) });
    expect(g?.labels).toEqual(["2021", "2022", "2023"]);
    expect(g?.time).toBe(true);
  });

  test("8: indicator answers stay bars labelled by indicator", () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({ indikator_no: i + 1, indikator: `Indikator ${i + 1}`, nilai: i / 4 }));
    const g = chartOf({ columns: ["indikator_no", "indikator", "nilai"], rows });
    expect(g?.labels[0]).toBe("Indikator 1");
    expect(g?.name).toBe("nilai");
    expect(g?.time).toBe(false);
  });
});
