//! Parity with the TypeScript oracle: every line of `tests/parity/spm-hitung.cases` must give the
//! same value here. Protected path: weaken nothing here to get green (AGENTS.md).
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing,
    reason = "test code"
)]

use pemdi_domain::spm::{
    capaian_bidang, capaian_layanan, kategori_spm, seri_layanan, CapaianLayanan, JenisNilai,
    NilaiSpm, TitikSeriSpm, Wilayah,
};
use serde_json::{Map, Value};

/// `PARITY_CASES` points at another case file (unseen cases at review, `scripts/oracle/unseen.sh`);
/// by default the committed file is read.
fn cases() -> String {
    let path = std::env::var("PARITY_CASES").unwrap_or_else(|_| {
        concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../../tests/parity/spm-hitung.cases"
        )
        .to_owned()
    });
    std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("cannot read {path}: {e}"))
}

fn num(v: &Value) -> f64 {
    v.as_f64().expect("number argument")
}

fn tahun(v: &Value) -> i32 {
    i32::try_from(v.as_i64().expect("whole year")).unwrap()
}

fn opt_str(v: &Value) -> Option<String> {
    v.as_str().map(str::to_owned)
}

fn wilayah(v: &Value) -> Wilayah {
    match v.as_str() {
        Some("tubaba") => Wilayah::Tubaba,
        Some("lampung") => Wilayah::Lampung,
        other => panic!("unknown wilayah {other:?}"),
    }
}

fn row(v: &Value) -> NilaiSpm {
    NilaiSpm {
        layanan: opt_str(&v["layanan"]),
        bidang: opt_str(&v["bidang"]),
        tahun: tahun(&v["tahun"]),
        jenis: match v["jenis"].as_str() {
            Some("sasaran") => JenisNilai::Sasaran,
            Some("terlayani") => JenisNilai::Terlayani,
            Some("capaian") => JenisNilai::Capaian,
            Some("indeks") => JenisNilai::Indeks,
            other => panic!("unknown jenis {other:?}"),
        },
        nilai: num(&v["nilai"]),
        satuan: v["satuan"].as_str().unwrap().to_owned(),
        wilayah: wilayah(&v["wilayah"]),
        sumber: v["sumber"].as_str().unwrap().to_owned(),
        halaman: v["halaman"].as_u64().map(|h| u32::try_from(h).unwrap()),
        lokasi: v["lokasi"].as_str().unwrap().to_owned(),
        kutipan: v["kutipan"].as_str().unwrap().to_owned(),
        catatan: opt_str(&v["catatan"]),
        terverifikasi: v["terverifikasi"].as_bool().unwrap(),
    }
}

fn rows(v: &Value) -> Vec<NilaiSpm> {
    v.as_array().unwrap().iter().map(row).collect()
}

/// Numbers compare by value (so 1 and 1.0, 0 and -0 are equal); non-finite ones travel as strings.
fn same(expected: &Value, got: &Value) -> bool {
    match (expected, got) {
        (Value::Number(a), Value::Number(b)) => a.as_f64() == b.as_f64(),
        (Value::Array(a), Value::Array(b)) => {
            a.len() == b.len() && a.iter().zip(b).all(|(x, y)| same(x, y))
        }
        (Value::Object(a), Value::Object(b)) => {
            a.len() == b.len() && a.iter().all(|(k, x)| b.get(k).is_some_and(|y| same(x, y)))
        }
        _ => expected == got,
    }
}

fn number(x: f64) -> Value {
    if x.is_finite() {
        serde_json::json!(x)
    } else if x.is_nan() {
        Value::String("NaN".into())
    } else if x > 0.0 {
        Value::String("Infinity".into())
    } else {
        Value::String("-Infinity".into())
    }
}

/// TS `?:` fields: a `None` is left out of the object, as `JSON.stringify` drops `undefined`.
fn put(o: &mut Map<String, Value>, key: &str, x: Option<f64>) {
    if let Some(x) = x {
        o.insert(key.into(), number(x));
    }
}

fn capaian_json(c: CapaianLayanan) -> Value {
    let mut o = Map::new();
    put(&mut o, "sasaran", c.sasaran);
    put(&mut o, "terlayani", c.terlayani);
    put(&mut o, "capaian", c.capaian);
    Value::Object(o)
}

/// `capaian` is always present (`capaian ?? null`); `sasaran` and `terlayani` stay optional.
fn titik_json(t: &TitikSeriSpm) -> Value {
    let mut o = Map::new();
    o.insert("tahun".into(), t.tahun.into());
    o.insert("capaian".into(), t.capaian.map_or(Value::Null, number));
    put(&mut o, "sasaran", t.sasaran);
    put(&mut o, "terlayani", t.terlayani);
    Value::Object(o)
}

fn run(input: &Value) -> Value {
    let a = input["args"].as_array().unwrap();
    match input["fn"].as_str().unwrap() {
        "capaianLayanan" => capaian_json(capaian_layanan(
            &rows(&a[0]),
            a[1].as_str().unwrap(),
            tahun(&a[2]),
        )),
        "capaianBidang" => capaian_bidang(&rows(&a[0]), a[1].as_str().unwrap(), tahun(&a[2]))
            .map_or(Value::Null, number),
        "kategoriSpm" => Value::String(kategori_spm(num(&a[0])).label().into()),
        "seriLayanan" => {
            let w = a.get(2).map_or(Wilayah::Tubaba, wilayah);
            let seri = seri_layanan(&rows(&a[0]), a[1].as_str().unwrap(), w);
            Value::Array(seri.iter().map(titik_json).collect())
        }
        other => panic!("no Rust port for {other}"),
    }
}

/// Non-comment lines as (line, input, expected).
fn parsed(cases: &str) -> Vec<(&str, Value, Value)> {
    cases
        .lines()
        .filter(|l| !l.starts_with('#') && !l.trim().is_empty())
        .map(|line| {
            let (input, expected) = line.split_once(" => ").expect("case line has ' => '");
            (
                line,
                serde_json::from_str(input).unwrap(),
                serde_json::from_str(expected).unwrap(),
            )
        })
        .collect()
}

#[test]
fn spm_hitung_matches_oracle() {
    let cases = cases();
    let all = parsed(&cases);
    let mut failures = Vec::new();
    for (line, input, expected) in &all {
        let got = run(input);
        if !same(expected, &got) {
            failures.push(format!("{line}\n    got {got}"));
        }
    }
    assert!(!all.is_empty(), "no cases read");
    assert!(
        failures.is_empty(),
        "{} of {count} cases differ:\n{}",
        failures.len(),
        failures.join("\n"),
        count = all.len()
    );
}

/// The undefined-vs-null rule is the point of this module: the oracle must show both shapes and the
/// port must match them key for key (`same` compares object keys, so an extra `null` fails).
#[test]
fn absent_keys_and_null_capaian_are_covered() {
    let cases = cases();
    let all = parsed(&cases);
    let mut layanan_absent = 0;
    let mut seri_null = 0;
    for (line, input, expected) in &all {
        match input["fn"].as_str().unwrap() {
            "capaianLayanan" => {
                let o = expected.as_object().unwrap();
                if !o.contains_key("sasaran") || !o.contains_key("terlayani") {
                    layanan_absent += 1;
                    assert_eq!(
                        capaian_json_keys(&run(input)),
                        capaian_json_keys(expected),
                        "{line}"
                    );
                }
            }
            "seriLayanan" => {
                for (t, e) in run(input)
                    .as_array()
                    .unwrap()
                    .iter()
                    .zip(expected.as_array().unwrap())
                {
                    if e["capaian"].is_null() {
                        seri_null += 1;
                        assert!(t.get("capaian").is_some_and(Value::is_null), "{line}");
                    }
                    for k in ["sasaran", "terlayani"] {
                        assert_eq!(t.get(k).is_some(), e.get(k).is_some(), "{k} in {line}");
                    }
                }
            }
            _ => {}
        }
    }
    assert!(
        layanan_absent > 0,
        "no capaianLayanan case with an absent key"
    );
    assert!(seri_null > 0, "no seriLayanan case with capaian null");
}

fn capaian_json_keys(v: &Value) -> Vec<&String> {
    v.as_object().unwrap().keys().collect()
}
