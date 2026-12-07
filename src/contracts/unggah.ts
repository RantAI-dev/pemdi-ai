// Sementara sampai PORT-4 membangkitkan berkas ini dari rust/crates/pemdi-contracts.

import type { Dokumen } from "./dokumen";

/** One upload as the lakehouse reports it (GET /api/upload/status, and the list at GET /api/upload). */
export type Upload = {
  id: string;
  originalFilename: string;
  sizeBytes: number;
  status: "uploaded" | "ingesting" | "ingested" | "failed";
  createdAt: string;
  updatedAt: string;
  bronzeTable?: string;
  loadMode?: string;
  rows?: number;
  runId?: string;
  error?: string;
  workbook?: { sheets: { name: string; visible: boolean }[]; defaultSheet: string };
  duplicateOf?: Upload;
};

export type Preview = {
  using: { encoding: "utf-8" | "utf-16"; delimiter: string; headerRow: number; sheet?: string };
  columns: string[];
  rows: string[][];
  truncated: boolean;
};

/** POST /api/upload (multipart `file`, `opd`): `kind: "tabel"` carries the upload fields, any other kind `dok`. */
export type HasilUnggah = {
  kind: string;
  dok?: Dokumen & { antre: boolean };
  upload?: Upload;
  preview?: Preview;
  sheets?: string[];
  suggestedTable?: string;
};

/** POST /api/upload/ingest */
export type PermintaanIngest = { id: string; table?: string; sheet?: string; mode?: string; dryRun?: boolean };

/** POST /api/upload/ingest answer to `dryRun`. */
export type PreviewIngest = { preview: Preview };

/** POST /api/upload/ingest answer: the table being loaded. */
export type Ingest = { table: string; upload: Upload };
