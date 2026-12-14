// The one place that turns an error `code` into the Indonesian text a page shows. Server text is never shown.
import { ApiError } from "@/api/client";
import { ERROR_CODES, type ErrorCode } from "@/contracts/api-error";

type Teks = { judul: string; pesan: string };

export const PESAN: Record<ErrorCode, Teks> = {
  invalid_request: { judul: "Permintaan tidak valid", pesan: "Periksa kembali isian yang dikirim." },
  unauthenticated: { judul: "Belum masuk", pesan: "Masuk kembali untuk melanjutkan." },
  permission_denied: { judul: "Tidak diizinkan", pesan: "Akun ini tidak punya akses ke bagian tersebut." },
  not_found: { judul: "Tidak ditemukan", pesan: "Data yang dicari tidak ada atau sudah dipindahkan." },
  method_not_allowed: { judul: "Tindakan tidak tersedia", pesan: "Bagian ini tidak menerima tindakan tersebut." },
  conflict: { judul: "Bentrok dengan data lain", pesan: "Muat ulang halaman, lalu ulangi." },
  payload_too_large: { judul: "Berkas terlalu besar", pesan: "Perkecil berkasnya, lalu unggah lagi." },
  unsupported_media_type: { judul: "Jenis berkas tidak didukung", pesan: "Pakai PDF, DOCX, XLSX, atau gambar." },
  rate_limited: { judul: "Terlalu banyak permintaan", pesan: "Tunggu sebentar, lalu coba lagi." },
  internal: { judul: "Ada gangguan di sisi kami", pesan: "Coba lagi; bila berulang, sampaikan nomor rujukan di bawah." },
  upstream_failed: { judul: "Layanan terkait sedang bermasalah", pesan: "Coba lagi beberapa saat lagi." },
  unavailable: { judul: "Layanan sedang tidak tersedia", pesan: "Coba lagi beberapa saat lagi." },
  timeout: { judul: "Permintaan terlalu lama", pesan: "Coba lagi; bila sering terjadi, perkecil rentang datanya." },
};

function dariStatus(status: number | undefined): ErrorCode {
  if (status === 401) return "unauthenticated";
  if (status === 404) return "not_found";
  if (status === 429) return "rate_limited";
  if (status === 502) return "upstream_failed";
  if (status === 503) return "unavailable";
  if (status === 504) return "timeout";
  if (status !== undefined && status >= 400 && status <= 499) return "invalid_request";
  return "internal";
}

export function pesanGalat(code: ErrorCode | undefined, status?: number): Teks {
  const dikenal = code !== undefined && Object.hasOwn(PESAN, code) ? code : undefined;
  // The client gives a legacy 401/404/429 the code `invalid_request`; an HTTP error status that is not
  // the code's own status means the code was guessed, so the status decides. A stream error arrives with 200.
  if (dikenal && (status === undefined || status < 400 || ERROR_CODES[dikenal].status === status)) return PESAN[dikenal];
  return PESAN[dariStatus(status)];
}

export function rujukan(requestId: string | undefined): string | null {
  return requestId ? `Rujukan: ${requestId}` : null;
}

/** The single line a page shows for anything a `catch` received. */
export function teksGalat(e: unknown): string {
  const api = e instanceof ApiError ? e : undefined;
  const { judul, pesan } = pesanGalat(api?.code, api?.status);
  const ruj = rujukan(api?.requestId);
  return ruj ? `${judul}. ${pesan} ${ruj}` : `${judul}. ${pesan}`;
}
