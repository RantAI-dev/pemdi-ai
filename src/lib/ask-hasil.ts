import type { Row, ToolTrace } from "@/lib/lakehouse";

const angka = (v: unknown) => v !== null && v !== "" && !Number.isNaN(Number(v));

/** 2–40 rows with a label and a number: something the chat can draw. */
export function bisaDigambar(t: ToolTrace) {
  const rows = (t.result as { rows?: Row[] } | undefined)?.rows ?? [];
  if (rows.length < 2 || rows.length > 40) return false;
  const cols = Object.keys(rows[0] ?? {});
  return cols.length >= 2 && cols.some((c) => rows.every((r) => angka(r[c])));
}

const CARI = [" like ", " ilike ", "position(", "match("];

/** "How many rows contain this keyword": a query to search with, not one that answers. */
export function eksplorasi(t: ToolTrace) {
  const sql = typeof t.args?.sql === "string" ? t.args.sql : "";
  const bersih = sql
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/--[^\n]*/g, " ")
    .toLowerCase();
  return bersih.includes("count(") && CARI.some((k) => bersih.includes(k));
}

/**
 * The last drawable answer query, else the last answer query. The copilot often
 * ends with a keyword search or a one-row check; neither should win the chart.
 * Only keyword searches ran: use them, so the answer still shows a table.
 */
export function pilihRun(runs: ToolTrace[]): ToolTrace | undefined {
  const jawaban = runs.filter((t) => !eksplorasi(t));
  const kandidat = jawaban.length ? jawaban : runs;
  return kandidat.filter(bisaDigambar).pop() ?? kandidat[kandidat.length - 1];
}

/** The `done` line: the answer with the SQL it ran and that query's rows. */
export function susunHasil(body: { answer?: string; toolTrace?: ToolTrace[] }) {
  const runs = (body.toolTrace ?? []).filter((t) => t.tool === "run_sql" && t.ok);
  const last = pilihRun(runs);
  const data = last?.result as { columns?: string[]; rows?: Row[] } | undefined;
  return {
    type: "done",
    answer: body.answer ?? "",
    sql: typeof last?.args?.sql === "string" ? last.args.sql : null,
    columns: data?.columns ?? (data?.rows?.[0] ? Object.keys(data.rows[0]) : []),
    rows: data?.rows ?? [],
    queries: runs.length,
  };
}
