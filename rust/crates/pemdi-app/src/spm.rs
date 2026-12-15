//! Capaian SPM: conversion between the file/wire shapes (`pemdi_contracts::spm`) and the domain
//! (`pemdi_domain::spm`). The endpoint that uses it is `PORT-45`.

use pemdi_contracts::spm as kabel;
use pemdi_domain::spm as domain;

#[must_use]
pub fn nilai_dari_kabel(n: kabel::NilaiSpm) -> domain::NilaiSpm {
    domain::NilaiSpm {
        layanan: n.layanan,
        bidang: n.bidang,
        tahun: n.tahun,
        jenis: match n.jenis {
            kabel::JenisNilai::Sasaran => domain::JenisNilai::Sasaran,
            kabel::JenisNilai::Terlayani => domain::JenisNilai::Terlayani,
            kabel::JenisNilai::Capaian => domain::JenisNilai::Capaian,
            kabel::JenisNilai::Indeks => domain::JenisNilai::Indeks,
        },
        nilai: n.nilai,
        satuan: n.satuan,
        wilayah: match n.wilayah {
            kabel::Wilayah::Tubaba => domain::Wilayah::Tubaba,
            kabel::Wilayah::Lampung => domain::Wilayah::Lampung,
        },
        sumber: n.sumber,
        halaman: n.halaman,
        lokasi: n.lokasi,
        kutipan: n.kutipan,
        catatan: n.catatan,
        terverifikasi: n.terverifikasi,
    }
}

#[must_use]
pub fn capaian_ke_kabel(c: domain::CapaianLayanan) -> kabel::CapaianLayanan {
    kabel::CapaianLayanan {
        sasaran: c.sasaran,
        terlayani: c.terlayani,
        capaian: c.capaian,
    }
}

#[must_use]
pub fn titik_ke_kabel(t: domain::TitikSeriSpm) -> kabel::TitikSeriSpm {
    kabel::TitikSeriSpm {
        tahun: t.tahun,
        capaian: t.capaian,
        sasaran: t.sasaran,
        terlayani: t.terlayani,
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, reason = "test code")]

    use super::*;
    use serde_json::json;

    #[test]
    fn none_is_absent_except_capaian_in_the_series() {
        let c = capaian_ke_kabel(domain::CapaianLayanan {
            sasaran: Some(120.0),
            terlayani: None,
            capaian: None,
        });
        assert_eq!(
            serde_json::to_value(c).unwrap(),
            json!({ "sasaran": 120.0 })
        );

        let t = titik_ke_kabel(domain::TitikSeriSpm {
            tahun: 2024,
            capaian: None,
            sasaran: None,
            terlayani: Some(5.0),
        });
        assert_eq!(
            serde_json::to_value(t).unwrap(),
            json!({ "tahun": 2024, "capaian": null, "terlayani": 5.0 })
        );
    }

    #[test]
    fn reads_a_nilai_json_row() {
        let row = json!({
            "layanan": null, "bidang": "pendidikan", "tahun": 2025, "jenis": "indeks",
            "nilai": 97.5, "satuan": "%", "wilayah": "tubaba", "sumber": "s", "halaman": 12,
            "lokasi": "", "kutipan": "", "catatan": null, "terverifikasi": true
        });
        let n = nilai_dari_kabel(serde_json::from_value(row).unwrap());
        assert_eq!(n.layanan, None);
        assert_eq!(n.jenis, domain::JenisNilai::Indeks);
        assert_eq!(n.wilayah, domain::Wilayah::Tubaba);
        assert_eq!(n.halaman, Some(12));
    }
}
