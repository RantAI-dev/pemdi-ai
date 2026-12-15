//! Capaian SPM shapes, as `src/lib/spm.ts` and `src/lib/spm-hitung.ts` produce them today. TS `?:`
//! fields are absent when empty, not `null`: the UI reads a `null` there as "0".

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Wilayah {
    Tubaba,
    Lampung,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum JenisNilai {
    Sasaran,
    Terlayani,
    Capaian,
    Indeks,
}

/// One row of `src/data/spm/nilai.json`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct NilaiSpm {
    /// `null` = a value at bidang or kabupaten level.
    pub layanan: Option<String>,
    pub bidang: Option<String>,
    pub tahun: i32,
    pub jenis: JenisNilai,
    pub nilai: f64,
    pub satuan: String,
    pub wilayah: Wilayah,
    pub sumber: String,
    pub halaman: Option<u32>,
    pub lokasi: String,
    pub kutipan: String,
    pub catatan: Option<String>,
    pub terverifikasi: bool,
}

/// `CapaianLayanan`: every field optional (`?:`).
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct CapaianLayanan {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sasaran: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub terlayani: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub capaian: Option<f64>,
}

/// `TitikSeriSpm`: `capaian` is always present (`null` when unknown); the others are optional.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TitikSeriSpm {
    pub tahun: i32,
    pub capaian: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sasaran: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub terlayani: Option<f64>,
}
