export type Hasil = { columns: string[]; rows: Record<string, unknown>[] };
export type Grafik = { labels: string[]; values: number[]; name: string; time: boolean };

const isNum = (v: unknown) => v !== null && v !== "" && !Number.isNaN(Number(v));
const TANGGAL = /^\d{4}(-\d{2})?(-\d{2})?$/;
const KOLOM_WAKTU = /^(tahun|year|periode|tanggal|bulan)$/i;

// One non-date label is allowed so a trailing "Jumlah"/"Total" row does not break a time series.
const cukupTanggal = (labels: string[]) => {
  const n = labels.filter((l) => TANGGAL.test(l)).length;
  return n >= 2 && n >= labels.length - 1;
};

function kolomWaktu(r: Hasil): string | undefined {
  return r.columns.find((c) => {
    if (!KOLOM_WAKTU.test(c) || r.rows.some((row) => row[c] == null)) return false;
    const labels = r.rows.map((row) => String(row[c]));
    return new Set(labels).size === labels.length && cukupTanggal(labels);
  });
}

export function chartOf(r: Hasil): Grafik | null {
  if (r.rows.length < 2 || r.rows.length > 40 || r.columns.length < 2) return null;
  const numeric = r.columns.filter((c) => r.rows.every((row) => isNum(row[c])));
  const labelCol = kolomWaktu(r) ?? r.columns.find((c) => !numeric.includes(c)) ?? r.columns[0];
  // A numbering column ("no", "indikator_no") is an identifier, not a measure.
  const valueCol = numeric.filter((c) => c !== labelCol && !/(^|_)(no|id|nomor)$/i.test(c)).pop() ?? numeric.find((c) => c !== labelCol);
  if (!valueCol) return null;
  const labels = r.rows.map((row) => String(row[labelCol] ?? ""));
  return { labels, values: r.rows.map((row) => Number(row[valueCol])), name: valueCol, time: cukupTanggal(labels) };
}
