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

export type Sort = { key: "no" | "bobot" | "temuan" | "butuh" | "nilai" | "hilang"; dir: 1 | -1 };

export type Hasil = ReturnType<typeof hitungIndeks>;
export type AspekTampil = Hasil["aspek"][number] & { nilai: number | null; tentatif: boolean };
export type PerInd = DasborData["indikator"][number] & { temuan: number; butuh: number; terpenuhi: number; hilang: number | null };
