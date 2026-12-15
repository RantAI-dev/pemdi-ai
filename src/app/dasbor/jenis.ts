import type { Aspek, hitungIndeks } from "@/data/pemdi";

export type Status = "terpenuhi" | "sebagian" | "perlu_dicek" | "belum_ada";

export type DasborData = {
  llm: boolean;
  lakehouse: boolean;
  aspek: Aspek[];
  indikator: { no: number; aspek: number; nama: string; bobot: number; nilai: number | null; penilai: "AI" | "Manual" | null; penjelasan: string; jawaban: number }[];
  temuan: { indikator: number; tingkat: number; pernyataan: string; kutipan: string; opd: string; nama: string; id: string }[];
  kebutuhan: { id: string; indikator: number; nama: string; status: Status; pemilik: string; lingkup: "kabupaten" | "opd"; tingkat: number; diminta: string[]; belum: string[]; opdBukti: string[]; berkas: number }[];
  dok: { id: string; opd: string; jenis: string; metode: string; terbaca: boolean; ai: "selesai" | "gagal" | null; jenisDokumen: string }[];
  metrik: { nama: string; nilai: string; satuan: string; periode: string; indikator: number | null; opd: string; berkas: string }[];
  opd: { opd: string; status: string; pertanyaan: number; terjawab: number }[];
};

export type Tab = "ringkasan" | "indikator" | "temuan";

export const WARNA = "var(--viz-pemdi)";
export const pendek = (s: string) => s.replace("Tingkat Kematangan ", "").replace(" Layanan Digital Pemerintah", "");
export const pendekAspek = (s: string) => s.replace(/ Layanan Digital Pemerintah$/, "");
export const tombol = "inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium hover:bg-muted";

export const JUDUL: Record<Tab, { judul: string; info: string }> = {
  ringkasan: {
    judul: "Indeks Pemdi",
    info: "7 aspek dan 20 indikator Permen PANRB 8/2026, skala 1–5. Angka di sini dihasilkan dari dokumen OPD yang dibaca AI, bukan hasil evaluasi resmi.",
  },
  indikator: { judul: "Aspek & Indikator", info: "Nilai tiap indikator beserta dasar penilaiannya. Klik baris untuk melihat rinciannya." },
  temuan: { judul: "Temuan Dokumen", info: "Fakta kondisi saat ini yang diekstrak AI dari dokumen OPD, per indikator, tingkat kematangan, dan OPD, beserta angka yang dilaporkan dokumennya." },
};

export const STATUS: { key: Status; nama: string; warna: string }[] = [
  { key: "belum_ada", nama: "Belum ada", warna: "var(--status-serious)" },
  { key: "sebagian", nama: "Sebagian", warna: "var(--status-warning)" },
  { key: "perlu_dicek", nama: "Perlu dicek", warna: "var(--viz-ref)" },
  { key: "terpenuhi", nama: "Terpenuhi", warna: "var(--status-good)" },
];

export type Sort = { key: "no" | "bobot" | "temuan" | "butuh" | "nilai" | "hilang"; dir: 1 | -1 };

export type Hasil = ReturnType<typeof hitungIndeks>;
export type AspekTampil = Hasil["aspek"][number] & { nilai: number | null; tentatif: boolean };
export type PerInd = DasborData["indikator"][number] & { temuan: number; butuh: number; terpenuhi: number; hilang: number | null };
