//! Port of `src/lib/spm-hitung.ts`: capaian per jenis layanan and per bidang, the kategori bands
//! and the yearly series. Formula from the SPM reports (Permendagri 59/2021): capaian % =
//! terlayani / sasaran x 100, target 100%; a capaian the report states is used as is.
//! The wire shapes (absent vs `null` fields) live in `pemdi-contracts::spm`.

/// Region a value was reported for.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Wilayah {
    Tubaba,
    Lampung,
}

/// What a row measures.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum JenisNilai {
    Sasaran,
    Terlayani,
    Capaian,
    Indeks,
}

/// One reported SPM value (`NilaiSpm` in `src/lib/spm.ts`).
#[derive(Debug, Clone, PartialEq)]
pub struct NilaiSpm {
    /// `None` = a value at bidang or kabupaten level.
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

/// Capaian of one jenis layanan in one year. `None` fields are absent on the wire, not `null`.
#[derive(Debug, Clone, Copy, PartialEq, Default)]
pub struct CapaianLayanan {
    pub sasaran: Option<f64>,
    pub terlayani: Option<f64>,
    pub capaian: Option<f64>,
}

/// Sum in order from 0, as `reduce((a, b) => a + b, 0)`, so the f64 result equals JS. Not
/// `Iterator::sum`, whose start value for floats is not specified to be 0.
fn rata_rata(xs: &[f64]) -> Option<f64> {
    if xs.is_empty() {
        return None;
    }
    Some(xs.iter().fold(0.0, |a, b| a + b) / xs.len() as f64)
}

/// Compute from rows already filtered to one layanan and year.
fn dari_baris(baris: &[&NilaiSpm]) -> CapaianLayanan {
    let sasaran = baris
        .iter()
        .find(|x| x.jenis == JenisNilai::Sasaran)
        .map(|x| x.nilai);
    let terlayani = baris
        .iter()
        .find(|x| x.jenis == JenisNilai::Terlayani)
        .map(|x| x.nilai);
    // One jenis layanan can be split into sub-indicators in the source table (e.g.
    // "rawan-bencana"), so its capaian is the average of the reported rows.
    let dilaporkan: Vec<f64> = baris
        .iter()
        .filter(|x| x.jenis == JenisNilai::Capaian)
        .map(|x| x.nilai)
        .collect();
    let dari_sasaran = match (sasaran, terlayani) {
        (Some(s), Some(t)) if s > 0.0 => Some((t / s) * 100.0),
        _ => None,
    };
    let capaian = rata_rata(&dilaporkan).or(dari_sasaran);
    CapaianLayanan {
        sasaran,
        terlayani,
        capaian,
    }
}

/// Capaian of one jenis layanan in one year: the reported capaian if any, else
/// terlayani / sasaran. Tubaba rows are preferred; all regions are used when there are none.
#[must_use]
pub fn capaian_layanan(nilai: &[NilaiSpm], layanan_id: &str, tahun: i32) -> CapaianLayanan {
    let semua: Vec<&NilaiSpm> = nilai
        .iter()
        .filter(|x| x.layanan.as_deref() == Some(layanan_id) && x.tahun == tahun)
        .collect();
    let tubaba: Vec<&NilaiSpm> = semua
        .iter()
        .copied()
        .filter(|x| x.wilayah == Wilayah::Tubaba)
        .collect();
    dari_baris(if tubaba.is_empty() { &semua } else { &tubaba })
}

/// Capaian of one bidang in one year: the reported bidang indeks if any, else the average
/// capaian of the jenis layanan in that bidang.
#[must_use]
pub fn capaian_bidang(nilai: &[NilaiSpm], bidang_id: &str, tahun: i32) -> Option<f64> {
    let dilaporkan = nilai.iter().find(|x| {
        x.layanan.is_none()
            && x.bidang.as_deref() == Some(bidang_id)
            && x.tahun == tahun
            && x.jenis == JenisNilai::Indeks
            && x.wilayah == Wilayah::Tubaba
    });
    if let Some(d) = dilaporkan {
        return Some(d.nilai);
    }
    // First-seen order, as `[...new Set(...)]`; the average depends on the summing order.
    let mut layanan: Vec<&str> = Vec::new();
    for x in nilai
        .iter()
        .filter(|x| x.bidang.as_deref() == Some(bidang_id) && x.wilayah == Wilayah::Tubaba)
    {
        if let Some(id) = x.layanan.as_deref() {
            if !layanan.contains(&id) {
                layanan.push(id);
            }
        }
    }
    let capaian: Vec<f64> = layanan
        .iter()
        .filter_map(|id| capaian_layanan(nilai, id, tahun).capaian)
        .collect();
    rata_rata(&capaian)
}

/// Category band of an SPM capaian.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum KategoriSpm {
    Tuntas,
    HampirTuntas,
    BelumTuntas,
}

impl KategoriSpm {
    /// The label the UI and the TypeScript code use.
    #[must_use]
    pub fn label(self) -> &'static str {
        match self {
            Self::Tuntas => "Tuntas",
            Self::HampirTuntas => "Hampir tuntas",
            Self::BelumTuntas => "Belum tuntas",
        }
    }
}

/// The report (Perbup 18/2026 Tabel 2.105) names the categories without thresholds, so the
/// dashboard contract's bands are used: Tuntas = 100%, Hampir tuntas >= 90%, else Belum tuntas.
/// NaN falls to Belum tuntas, as in TS.
#[must_use]
pub fn kategori_spm(persen: f64) -> KategoriSpm {
    if persen >= 100.0 {
        KategoriSpm::Tuntas
    } else if persen >= 90.0 {
        KategoriSpm::HampirTuntas
    } else {
        KategoriSpm::BelumTuntas
    }
}

pub const PITA_KATEGORI_SPM: &str = "Tuntas 100% · Hampir tuntas ≥90% · Belum tuntas <90%";

/// One year of a layanan series. On the wire `capaian` is `null` when `None`, while `sasaran`
/// and `terlayani` are absent.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct TitikSeriSpm {
    pub tahun: i32,
    pub capaian: Option<f64>,
    pub sasaran: Option<f64>,
    pub terlayani: Option<f64>,
}

/// Capaian series of one layanan by year, ascending, for one region. The TS default region is
/// `"tubaba"`; callers pass `Wilayah::Tubaba` for it.
#[must_use]
pub fn seri_layanan(nilai: &[NilaiSpm], layanan_id: &str, wilayah: Wilayah) -> Vec<TitikSeriSpm> {
    let cocok = |x: &&NilaiSpm| x.layanan.as_deref() == Some(layanan_id) && x.wilayah == wilayah;
    let mut tahun: Vec<i32> = Vec::new();
    for x in nilai.iter().filter(cocok) {
        if !tahun.contains(&x.tahun) {
            tahun.push(x.tahun);
        }
    }
    tahun.sort_unstable();
    tahun
        .into_iter()
        .map(|t| {
            let baris: Vec<&NilaiSpm> = nilai
                .iter()
                .filter(cocok)
                .filter(|x| x.tahun == t)
                .collect();
            let CapaianLayanan {
                sasaran,
                terlayani,
                capaian,
            } = dari_baris(&baris);
            TitikSeriSpm {
                tahun: t,
                capaian,
                sasaran,
                terlayani,
            }
        })
        .collect()
}
