/**
 * Fungsi ber-I/O yang dapat direkam, sejajar `modules.ts` (yang tetap murni). Implementasi
 * TypeScript lama adalah spesifikasinya. Modul diimpor saat dipanggil, karena `lakehouse.ts`
 * membaca LAKEHOUSE_URL ketika dimuat.
 */
import type { ChatMessage, UploadPreview } from "../../src/lib/lakehouse";

type Panggil = (args: unknown[]) => Promise<unknown>;
type ModulIo = { dasar: () => string; muat: () => Promise<Record<string, Panggil>> };

const teks = (v: unknown): string => String(v);
const opsional = (v: unknown): string | undefined => (v === undefined ? undefined : String(v));

export const MODULES_IO: Record<string, ModulIo> = {
  lakehouse: {
    dasar: () => process.env.LAKEHOUSE_URL ?? "http://localhost:8080",
    muat: async () => {
      const m = await import("../../src/lib/lakehouse");
      return {
        query: (a) => m.query(teks(a[0])),
        listUploads: () => m.listUploads(),
        getUpload: (a) => m.getUpload(teks(a[0])),
        deleteUpload: (a) => m.deleteUpload(teks(a[0])),
        createUpload: (a) => m.createUpload(teks(a[0]), teks(a[1]), opsional(a[2])),
        previewUpload: (a) => m.previewUpload(teks(a[0]), opsional(a[1])),
        ingestUpload: (a) => m.ingestUpload(teks(a[0]), a[1] as UploadPreview["using"] & { bronzeTable: string }),
        chat: (a) => m.chat(a[0] as ChatMessage[], teks(a[1])),
      };
    },
  },
  llm: {
    dasar: () => process.env.LLM_URL ?? "",
    muat: async () => {
      const m = await import("../../src/lib/llm");
      return { llmJson: (a) => m.llmJson(teks(a[0]), teks(a[1]), a[2] === undefined ? undefined : Number(a[2])) };
    },
  },
};

/** Galat sebagai `keluar`: jenis dan status, tanpa teks pesan. */
export function galatKeluar(e: Error): { galat: { jenis: string; status?: number } } {
  // LlmError tidak punya field status; llm.ts sendiri mengenalinya dari pesan (`menjawab 4\d\d`).
  const status = "status" in e ? Number(e.status) : Number(/^LLM menjawab (\d{3})/.exec(e.message)?.[1]);
  return { galat: { jenis: e.constructor.name, ...(status ? { status } : {}) } };
}
