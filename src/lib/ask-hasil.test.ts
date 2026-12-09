import { describe, expect, test } from "bun:test";
import { eksplorasi, susunHasil } from "@/lib/ask-hasil";
import type { Row, ToolTrace } from "@/lib/lakehouse";

const run = (sql: string, rows: Row[], ok = true): ToolTrace => ({
  tool: "run_sql",
  args: { sql },
  ok,
  result: { columns: Object.keys(rows[0] ?? {}), rows },
});

const JAWABAN = "SELECT tahun, sum(nilai) AS jumlah FROM spm GROUP BY tahun ORDER BY tahun";
const jawaban = run(
  JAWABAN,
  Array.from({ length: 12 }, (_, i) => ({ tahun: 2015 + i, jumlah: 100 + i })),
);

const KATA_KUNCI = "SELECT tabel, count(*) AS n FROM katalog WHERE judul LIKE '%data%' GROUP BY tabel";
const kataKunci = run(KATA_KUNCI, [
  { tabel: "a", n: 4 },
  { tabel: "b", n: 2 },
  { tabel: "c", n: 1 },
]);

const PEMERIKSAAN = "SELECT count(*) AS n FROM spm";
const pemeriksaan = run(PEMERIKSAAN, [{ n: 12 }]);

const gagal = run("SELECT * FROM tidak_ada", [], false);

const hasil = (...toolTrace: ToolTrace[]) => susunHasil({ answer: "jawab", toolTrace });

describe("susunHasil", () => {
  test("1: kueri jawaban menang atas kueri kata kunci sesudahnya", () => {
    const h = hasil(jawaban, kataKunci);
    expect(h.sql).toBe(JAWABAN);
    expect(h.rows).toHaveLength(12);
    expect(h.queries).toBe(2);
  });

  test("2: kueri jawaban menang atas kueri pemeriksaan satu baris", () => {
    expect(hasil(jawaban, pemeriksaan).sql).toBe(JAWABAN);
  });

  test("3: hanya kueri kata kunci tetap ditampilkan", () => {
    const h = hasil(kataKunci);
    expect(h.sql).toBe(KATA_KUNCI);
    expect(h.rows.length).toBeGreaterThan(0);
  });

  test("4: run yang gagal diabaikan", () => {
    const h = hasil(jawaban, kataKunci, gagal);
    expect(h.sql).toBe(JAWABAN);
    expect(h.queries).toBe(2);
  });

  test("5: tanpa run_sql", () => {
    expect(susunHasil({ answer: "jawab", toolTrace: [{ tool: "list_datasets", args: {}, ok: true, result: [] }] })).toEqual({
      type: "done",
      answer: "jawab",
      sql: null,
      columns: [],
      rows: [],
      queries: 0,
    });
  });

  test("6: count(*) tanpa LIKE bukan eksplorasi", () => {
    const sql = "SELECT opd, count(*) AS n FROM indikator GROUP BY opd";
    const perOpd = run(
      sql,
      Array.from({ length: 5 }, (_, i) => ({ opd: `OPD ${i}`, n: i + 1 })),
    );
    expect(eksplorasi(perOpd)).toBe(false);
    expect(hasil(jawaban, perOpd).sql).toBe(sql);
  });

  test("7: hanya run yang gagal", () => {
    const h = hasil(gagal);
    expect(h.sql).toBeNull();
    expect(h.queries).toBe(0);
  });
});

describe("eksplorasi", () => {
  test("pola hitung kata kunci, abaikan huruf besar dan komentar", () => {
    expect(eksplorasi(kataKunci)).toBe(true);
    expect(eksplorasi(run("select COUNT(*) from t where position(judul, 'data') > 0", []))).toBe(true);
    expect(eksplorasi(run("SELECT count(*) FROM t -- WHERE judul LIKE '%x%'", []))).toBe(false);
    expect(eksplorasi(run("SELECT count(*) FROM t /* ILIKE */", []))).toBe(false);
  });
});
