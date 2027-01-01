import type { Status, Tab } from "./jenis";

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
