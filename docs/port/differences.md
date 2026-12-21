# Perbedaan yang disengaja: TypeScript dan Rust

Semua yang dilakukan implementasi Rust secara berbeda dengan sengaja. Perilaku yang berbeda dan
tidak tercatat di sini adalah bug.

| # | Di mana | Perilaku lama | Perilaku baru | Alasan | Disetujui, tanggal |
|---|---|---|---|---|---|
| D-1 | Oracle dan test paritas | `JSON.stringify` mengubah `NaN`/`Infinity` menjadi `null` | Oracle mencetak angka tak hingga sebagai string `"NaN"`, `"Infinity"`, `"-Infinity"`, dan test paritas Rust melakukan hal yang sama | Agar perbedaan NaN/Infinity tetap terlihat, tidak hilang menjadi `null` | owner (lewat `DEC-1`), 2026-11-25 |
| D-2 | Test paritas | Angka JSON ditulis `1` | `serde_json` menulis `1.0`; angka dibandingkan sebagai nilai (`1 == 1.0`, `0 == -0`), dan `serde_json` memakai fitur `float_roundtrip` supaya pembacaan desimal tidak membulatkan digit terakhir | Tanpa `float_roundtrip`, 18 dari 452 kasus `makro-hitung` gagal padahal hasil hitungnya identik | owner (lewat `DEC-1`), 2026-11-25 |
| D-3 | `NilaiSpm` (spm-hitung, `pemdi-contracts::spm`) | `tahun` dan `halaman` bertipe `number`, jadi pecahan diterima | `tahun` `i32`, `halaman` `Option<u32>`; baris dengan `tahun` pecahan, atau `halaman` pecahan atau negatif, gagal dibaca | Tahun dan halaman selalu bilangan bulat (semua baris `src/data/spm/nilai.json` hari ini); oracle hanya membangkitkan tahun bulat | menunggu owner (`PORT-14`) |
| D-4 | `Nilai` (pemdi, `hitung_indeks`) | `indikator` bertipe `number`, jadi pecahan atau negatif diterima (tidak cocok dengan indikator mana pun, tetapi ikut dihitung di `terisi`) | `indikator` `u32` | Nomor indikator selalu bilangan bulat 1–20; oracle hanya membangkitkan bilangan bulat tak negatif (termasuk nomor tak dikenal 0, 21, 50, 99, 1000) | menunggu owner (`PORT-11`) |

## Bug lama yang ikut diporting

Diporting apa adanya supaya paritas tetap terjaga. Masing-masing diperbaiki setelah cutover.

| # | Di mana | Apa yang salah | Backlog |
|---|---|---|---|
| B-1 | `capaian` (makro-hitung) | Target negatif tidak ditolak; untuk indikator "turun" dengan target negatif hasilnya bisa ratusan persen. Belum ada indikator dengan target negatif, jadi belum muncul di dasbor | `PORT-50` |
