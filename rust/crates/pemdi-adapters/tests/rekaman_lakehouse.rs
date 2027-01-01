//! Rekaman `src/lib/lakehouse.ts` diputar ulang lewat server lokal, tanpa jaringan keluar.
//!
//! PORT-20: adapter belum ada, jadi kliennya `kirim_rekaman`, yang hanya membuktikan pemutarnya.
//! Ganti dengan fungsi `(base, rekaman) -> Value` yang membuat `LakehouseHttp` baru untuk `base`
//! (satu adapter per rekaman: sesi disimpan di dalamnya), memanggil `rekaman.masuk`, dan
//! memetakan galatnya ke `{"galat":{"jenis","status"}}`.
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing,
    reason = "test code"
)]

mod rekaman;

/// Kasus wajib di docs/core/specs/port-3.md.
const WAJIB: [&str; 12] = [
    "query-ok",
    "hapus-204",
    "sesi-401-lalu-200",
    "galat-500-json",
    "galat-500-teks",
    "koneksi-gagal",
    "set-cookie-ganda",
    "unggah-multipart",
    "unggahan-per-id",
    "preview-sheet",
    "ingest",
    "chat-ok",
];

#[tokio::test(flavor = "multi_thread")]
async fn rekaman_lakehouse() {
    let semua = rekaman::muat("lakehouse", &WAJIB);
    rekaman::putar_semua(&semua, rekaman::kirim_rekaman).await;
}
