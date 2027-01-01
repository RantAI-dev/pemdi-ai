/**
 * Skenario rekaman: masukan fungsi dan jawaban upstream karangan. Seluruh data dan kredensial di
 * sini palsu. Ubah di sini, lalu `bun scripts/oracle/rekam.ts <modul> --sintetis`; jangan
 * menyunting `tests/rekaman/` dengan tangan.
 */
import type { Header, Rekaman } from "./rekaman";

export type Jawaban = { status: number; responseHeaders?: Header; responseBody?: string | null } | { galat: "koneksi" };
type Skenario = { masuk: Rekaman["masuk"]; jawaban: Jawaban[]; /** env uji yang tidak diisi */ tanpa?: (keyof typeof ENV_UJI)[] };

export const SUMBER_SINTETIS = "sintetis: jawaban upstream karangan dari scripts/oracle/skenario-io.ts";

export const ENV_UJI = {
  LAKEHOUSE_URL: "http://lakehouse.invalid",
  LAKEHOUSE_EMAIL: "uji@contoh.invalid",
  LAKEHOUSE_PASSWORD: "sandi-palsu-uji",
  LAKEHOUSE_TENANT_ID: "penyewa-palsu-uji",
  LLM_URL: "http://llm.invalid",
  LLM_MODEL: "model-uji",
  LLM_KEY: "kunci-palsu-uji",
  LLM_SESSION: "sesi-palsu-uji",
};

const json = (status: number, isi: unknown): Jawaban => ({
  status,
  responseHeaders: { "content-type": "application/json" },
  responseBody: JSON.stringify(isi),
});
const teks = (status: number, isi: string): Jawaban => ({ status, responseHeaders: { "content-type": "text/plain" }, responseBody: isi });
const login = (...cookie: string[]): Jawaban => ({
  status: 200,
  responseHeaders: { "content-type": "application/json", "set-cookie": cookie },
  responseBody: '{"ok":true}',
});

const masuk = login("lh_session=sesi-lakehouse-palsu; Path=/; HttpOnly; SameSite=Lax");
const SQL = "SELECT kecamatan, jumlah FROM icecat_api.`bronze.contoh_kecamatan` LIMIT 2";
// Kolom sengaja tidak urut abjad: urutan kunci respons adalah bagian dari perilaku.
const hasilQuery = json(200, {
  columns: ["kecamatan", "jumlah"],
  rows: [
    { kecamatan: "Kecamatan Contoh A", jumlah: 12.5 },
    { kecamatan: "Kecamatan Contoh B", jumlah: null },
  ],
  rowCount: 2,
  truncated: false,
  metrics: { durationMs: 7 },
});
const unggahan = {
  id: "unggahan-uji-1",
  originalFilename: "contoh.csv",
  sizeBytes: 25,
  status: "uploaded",
  createdAt: "2026-01-02T03:04:05.000Z",
  updatedAt: "2026-01-02T03:04:05.000Z",
};
const CSV = "kode,nilai\nA-1,10\nA-2,20\n";
const NAMA_NONASCII = "contoh – kedua é.csv";

const lakehouse: Record<string, Skenario> = {
  "query-ok": { masuk: { fn: "query", args: [SQL] }, jawaban: [masuk, hasilQuery], tanpa: ["LAKEHOUSE_TENANT_ID"] },
  "hapus-204": { masuk: { fn: "deleteUpload", args: ["unggahan-uji-1"] }, jawaban: [masuk, { status: 204 }] },
  "sesi-401-lalu-200": {
    masuk: { fn: "query", args: [SQL] },
    jawaban: [masuk, json(401, { error: "Sesi berakhir." }), masuk, hasilQuery],
  },
  "galat-500-json": {
    masuk: { fn: "query", args: ["SELECT kolom_yang_tidak_ada"] },
    jawaban: [masuk, json(500, { error: "Kueri gagal.", detail: "Kolom tidak dikenal.", hint: "Periksa nama kolom." })],
  },
  "galat-500-teks": {
    masuk: { fn: "query", args: [SQL] },
    jawaban: [masuk, teks(500, "Galat karangan dari proksi. ".repeat(15))],
  },
  "koneksi-gagal": { masuk: { fn: "query", args: [SQL] }, jawaban: [masuk, { galat: "koneksi" }] },
  "koneksi-gagal-login": { masuk: { fn: "query", args: [SQL] }, jawaban: [{ galat: "koneksi" }] },
  "set-cookie-ganda": {
    masuk: { fn: "listUploads", args: [] },
    jawaban: [
      login("tema=gelap; Path=/", "lh_session=sesi-lakehouse-palsu; Path=/; HttpOnly", "bahasa=id; Path=/"),
      json(200, [unggahan]),
    ],
  },
  "unggah-multipart": { masuk: { fn: "createUpload", args: ["contoh.csv", CSV] }, jawaban: [masuk, json(201, unggahan)] },
  "unggah-nama-nonascii": {
    masuk: { fn: "createUpload", args: [NAMA_NONASCII, CSV] },
    jawaban: [masuk, json(201, { ...unggahan, originalFilename: NAMA_NONASCII })],
  },
  "unggahan-per-id": {
    masuk: { fn: "getUpload", args: ["unggahan-uji-1"] },
    jawaban: [masuk, json(200, { ...unggahan, status: "ingested", bronzeTable: "contoh_tabel", loadMode: "replace", rows: 2, runId: "run-uji-1" })],
  },
  "preview-sheet": {
    masuk: { fn: "previewUpload", args: ["unggahan-uji-1", "Data & Rekap 2026"] },
    jawaban: [
      masuk,
      json(200, {
        using: { encoding: "utf-8", delimiter: ",", headerRow: 1, sheet: "Data & Rekap 2026" },
        columns: ["kode", "nilai"],
        rows: [
          ["A-1", "10"],
          ["A-2", "20"],
        ],
        truncated: false,
      }),
    ],
  },
  ingest: {
    masuk: {
      fn: "ingestUpload",
      args: ["unggahan-uji-1", { encoding: "utf-8", delimiter: ",", headerRow: 1, bronzeTable: "contoh_tabel" }],
    },
    jawaban: [masuk, json(202, { upload: { ...unggahan, status: "ingesting" }, runId: "run-uji-1" })],
  },
  "chat-ok": {
    masuk: { fn: "chat", args: [[{ role: "user", content: "Berapa jumlah baris contoh?" }], "Tabel contoh_tabel berisi kode dan nilai."] },
    jawaban: [
      masuk,
      json(200, {
        answer: "Ada 2 baris.",
        toolTrace: [{ tool: "run_sql", args: { sql: "SELECT count() AS n FROM contoh_tabel" }, ok: true, result: { rows: [{ n: 2 }] } }],
      }),
    ],
  },
};

const selesai = (content: string, finish_reason = "stop"): Jawaban =>
  json(200, { choices: [{ finish_reason, message: { role: "assistant", content } }] });
const tanya = { fn: "llmJson", args: ["Nilai dokumen contoh.", "Isi dokumen karangan.", 500] };

const llm: Record<string, Skenario> = {
  normal: { masuk: tanya, jawaban: [selesai('{"skor":3,"alasan":"Dokumen contoh lengkap."}')] },
  "tanpa-sesi": { masuk: tanya, jawaban: [selesai('{"skor":3}')], tanpa: ["LLM_SESSION"] },
  "think-dibuang": { masuk: tanya, jawaban: [selesai('<think>Mungkin {"skor":1}?\nBukan.</think>\n{"skor":4}')] },
  // Terpotong diulang sekali dengan max_tokens dua kali lipat; di sini terpotong lagi, lalu gagal.
  "terpotong-length": { masuk: tanya, jawaban: [selesai('{"skor":', "length"), selesai('{"skor":3,"ala', "length")] },
  "base-resp-menolak": { masuk: tanya, jawaban: [json(200, { base_resp: { status_code: 1008, status_msg: "saldo contoh habis" } })] },
  "koma-di-ujung": { masuk: tanya, jawaban: [selesai('Berikut hasilnya: {"skor":2,"butir":["a","b",],}')] },
  "tanpa-objek": { masuk: tanya, jawaban: [selesai("Maaf, tidak bisa."), selesai("Tetap tidak bisa.")] },
  // Kode lama tidak mengulang 4xx apa pun, termasuk 429 (llm.ts:68).
  "galat-429": { masuk: tanya, jawaban: [teks(429, "terlalu banyak permintaan")] },
  "galat-401": { masuk: tanya, jawaban: [json(401, { error: { message: "kunci ditolak" } })] },
  "galat-500-ulang-token-ganda": { masuk: tanya, jawaban: [teks(500, "galat sementara"), selesai('{"skor":5}')] },
};

export const SKENARIO: Record<string, Record<string, Skenario>> = { lakehouse, llm };
