// Sementara sampai PORT-4 membangkitkan berkas ini dari rust/crates/pemdi-contracts.
// Field names follow today's frozen `/api/dokumen` responses, snake_case included.

export type AiDokumen = {
  status: "selesai" | "gagal";
  error?: string;
  jenis_dokumen: string;
  judul: string;
  ringkasan: string;
  tahun: string;
  temuan: { indikator: number; pernyataan: string; tingkat: number; kutipan: string }[];
  metrik: { nama: string; nilai: string; satuan: string; periode: string }[];
  kebutuhan: string[];
};

export type Dokumen = {
  id: string;
  opd: string;
  nama: string;
  jenis: string;
  ukuran_kb: number;
  sumber: string;
  diunggah: string;
  karakter: number;
  metode: "teks" | "ocr" | "";
  ai?: AiDokumen;
};

export type Antrean = { aktif: string | null; sedang: string[]; menunggu: number; selesai: number; total: number; llm: boolean };

export type Sinkron = { state: "idle" | "running" | "failed"; error?: string };

/** GET /api/dokumen */
export type DaftarDokumen = { dokumen: Dokumen[]; antrean: Antrean; estimasi: boolean; sinkron: Sinkron };

/** POST /api/dokumen */
export type PermintaanProses = { ids: string[] | "semua"; ulang?: boolean; estimasi?: boolean };

/** POST /api/dokumen answer when documents were queued. */
export type HasilProses = { diantrekan: number; antrean: Antrean };

/** POST /api/dokumen answer to `{estimasi: true}`. */
export type Estimasi = { estimasi: true };
