// Sementara sampai PORT-4 membangkitkan berkas ini dari rust/crates/pemdi-contracts.

/** POST /api/login */
export type PermintaanMasuk = { nama: string; sandi: string };

/** POST /api/login answer; the session itself is the `pemdi_sesi` cookie. */
export type Sesi = { ok: true; nama: string };

/** POST /api/logout answer. */
export type Keluar = { ok: true };
