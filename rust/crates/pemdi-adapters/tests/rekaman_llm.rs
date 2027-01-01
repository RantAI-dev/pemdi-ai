//! Rekaman `src/lib/llm.ts` (`llmJson`) diputar ulang lewat server lokal, tanpa jaringan keluar.
//!
//! PORT-21: adapter belum ada, jadi kliennya `kirim_rekaman`, yang hanya membuktikan pemutarnya.
//! Ganti dengan fungsi `(base, rekaman) -> Value` yang membuat adapter LLM untuk `base`, memanggil
//! `rekaman.masuk`, dan memetakan galatnya ke `{"galat":{"jenis","status"}}`.
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing,
    reason = "test code"
)]

mod rekaman;

/// Kasus wajib di docs/core/specs/port-3.md. 429 tidak diulang oleh kode lama; `max_tokens` dua
/// kali lipat direkam di `terpotong-length` dan `galat-500-ulang-token-ganda`.
const WAJIB: [&str; 8] = [
    "normal",
    "think-dibuang",
    "terpotong-length",
    "base-resp-menolak",
    "koma-di-ujung",
    "tanpa-objek",
    "galat-429",
    "galat-401",
];

#[tokio::test(flavor = "multi_thread")]
async fn rekaman_llm() {
    let semua = rekaman::muat("llm", &WAJIB);
    rekaman::putar_semua(&semua, rekaman::kirim_rekaman).await;
}
