// Sementara sampai PORT-4 membangkitkan berkas ini dari rust/crates/pemdi-contracts.
// Field names follow today's frozen `/api/penilaian` responses, snake_case included.

export type Nilai = { indikator_no: number; nilai: number; penjelasan: string; penilai: "AI" | "Manual"; diperbarui: string };

export type TemuanBukti = { pernyataan: string; tingkat: number; kutipan: string };

export type Bukti = {
  jawaban: { opd: string; kode: string; jenis: string; pertanyaan: string; jawaban: string }[];
  berkas: { id: string; opd: string; nama: string; jenis: string; terbaca: boolean; dibacaAi: boolean; ringkasan: string; temuan: TemuanBukti[] }[];
};

export type Kebutuhan = {
  id: string;
  nama: string;
  status: "terpenuhi" | "sebagian" | "perlu_dicek" | "belum_ada";
  pemilik: string;
  tingkat: number;
  lingkup: string;
  diminta: string[];
  belum: string[];
  bukti: { id: string; nama: string; opd: string }[];
};

export type Sync = { state: "idle" | "running" | "failed"; error?: string };

/** GET /api/penilaian?i=1..20 */
export type DataPenilaian = { penilaian: Nilai[]; bukti: Bukti | null; buktiError?: string; kebutuhan?: Kebutuhan[]; sync: Sync; llm: boolean };

/** POST /api/penilaian; `nilai: null` clears the score. */
export type PermintaanNilai = { indikator_no: number; nilai: number | null; penjelasan: string; penilai: string };

/** POST /api/penilaian answer. */
export type HasilNilai = { penilaian: Nilai[]; sync: Sync };

/** POST /api/penilaian/ai */
export type PermintaanUsulan = { indikator_no: number };

/** POST /api/penilaian/ai answer. */
export type UsulanAi = { nilai: number; penjelasan: string; kekurangan: string[]; dasar: { temuan: number; jawaban: number; kebutuhanBelum: number } };
