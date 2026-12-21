//! Parity with the TypeScript oracle: every line of `tests/parity/pemdi.cases` must give the same
//! value here. Protected path: weaken nothing here to get green (AGENTS.md).
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing,
    reason = "test code"
)]

use pemdi_domain::pemdi::{
    hitung_indeks, predikat, Aspek, HasilIndeks, Indikator, KriteriaIndikator, Nilai, Predikat,
    ASPEK, INDIKATOR, KRITERIA, PREDIKAT,
};
use serde_json::{json, Value};

/// `PARITY_CASES` points at another case file (unseen cases at review, `scripts/oracle/unseen.sh`);
/// by default the committed file is read.
fn cases() -> String {
    let path = std::env::var("PARITY_CASES").unwrap_or_else(|_| {
        concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../../tests/parity/pemdi.cases"
        )
        .to_owned()
    });
    std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("cannot read {path}: {e}"))
}

fn num(v: &Value) -> f64 {
    v.as_f64().expect("number argument")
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
        json!(x)
    } else if x.is_nan() {
        Value::String("NaN".into())
    } else if x > 0.0 {
        Value::String("Infinity".into())
    } else {
        Value::String("-Infinity".into())
    }
}

/// `indeks` and `sementara` are `null` (not absent) when not scored.
fn opt(x: Option<f64>) -> Value {
    x.map_or(Value::Null, number)
}

fn aspek_json(a: &Aspek) -> Value {
    json!({ "no": a.no, "nama": a.nama, "bobot": a.bobot })
}

fn indikator_json(i: &Indikator) -> Value {
    json!({ "no": i.no, "aspek": i.aspek, "nama": i.nama, "bobot": i.bobot })
}

fn predikat_json(p: &Predikat) -> Value {
    json!({ "level": p.level, "nama": p.nama, "label": p.label, "min": p.min, "max": p.max })
}

fn kriteria_json(k: &KriteriaIndikator) -> Value {
    let tingkat: Vec<Value> = k
        .tingkat
        .iter()
        .map(|t| json!({ "level": t.level, "kriteria": t.kriteria }))
        .collect();
    json!({ "no": k.no, "judul": k.judul, "deskripsi": k.deskripsi, "tingkat": tingkat })
}

/// Each aspect carries the `Aspek` fields (`{ ...a, indeks, ... }` in TS).
fn hasil_json(h: &HasilIndeks) -> Value {
    let aspek: Vec<Value> = h
        .aspek
        .iter()
        .map(|a| {
            let mut o = aspek_json(a.aspek);
            let m = o.as_object_mut().unwrap();
            m.insert("indeks".into(), opt(a.indeks));
            m.insert("sementara".into(), opt(a.sementara));
            m.insert("terisi".into(), a.terisi.into());
            m.insert("jumlah".into(), a.jumlah.into());
            o
        })
        .collect();
    json!({
        "aspek": aspek,
        "indeks": opt(h.indeks),
        "sementara": opt(h.sementara),
        "terisi": h.terisi,
        "jumlah": h.jumlah,
    })
}

fn nilai(v: &Value) -> Vec<Nilai> {
    v.as_array()
        .unwrap()
        .iter()
        .map(|n| Nilai {
            indikator: u32::try_from(n["indikator"].as_u64().expect("whole indikator")).unwrap(),
            nilai: num(&n["nilai"]),
        })
        .collect()
}

fn run(input: &Value) -> Value {
    let a = input["args"].as_array().unwrap();
    match input["fn"].as_str().unwrap() {
        "hitungIndeks" => hasil_json(&hitung_indeks(&nilai(&a[0]))),
        "predikat" => predikat_json(predikat(num(&a[0]))),
        "kerangka" => json!({
            "aspek": ASPEK.iter().map(aspek_json).collect::<Vec<_>>(),
            "indikator": INDIKATOR.iter().map(indikator_json).collect::<Vec<_>>(),
            "predikat": PREDIKAT.iter().map(predikat_json).collect::<Vec<_>>(),
        }),
        "kriteria" => usize::try_from(a[0].as_i64().unwrap())
            .ok()
            .and_then(|i| KRITERIA.get(i))
            .map_or(Value::Null, kriteria_json),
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
fn pemdi_matches_oracle() {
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

/// Every Tabel 4 boundary, and the value just below it, must be among the predikat cases.
#[test]
fn every_band_edge_is_covered() {
    let cases = cases();
    let all = parsed(&cases);
    let tried: Vec<f64> = all
        .iter()
        .filter(|(_, input, _)| input["fn"] == "predikat")
        .map(|(_, input, _)| num(&input["args"][0]))
        .collect();
    for p in &PREDIKAT {
        for edge in [p.min, p.min - 0.0001, p.max] {
            assert!(
                tried.iter().any(|t| (t - edge).abs() < 1e-9),
                "no predikat case at {edge}"
            );
        }
    }
}
