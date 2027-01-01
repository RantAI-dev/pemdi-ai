//! Parity with the TypeScript oracle: every line of `tests/parity/kebutuhan.cases` must give the
//! same value here. Protected path: weaken nothing here to get green (AGENTS.md).
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing,
    reason = "test code"
)]

use pemdi_domain::kebutuhan::{cocok, Kebutuhan, Lingkup, KEBUTUHAN};
use serde_json::{json, Value};

/// `PARITY_CASES` points at another case file (unseen cases at review, `scripts/oracle/unseen.sh`);
/// by default the committed file is read.
fn cases() -> String {
    let path = std::env::var("PARITY_CASES").unwrap_or_else(|_| {
        concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../../tests/parity/kebutuhan.cases"
        )
        .to_owned()
    });
    std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("cannot read {path}: {e}"))
}

/// `cocok` implements the flag `i` only, so that is the flag every row must carry in TypeScript.
/// `kode` is absent, not empty, when no survey question asks for the item.
fn baris(k: &Kebutuhan) -> Value {
    let mut o = json!({
        "id": k.id,
        "indikator": k.indikator,
        "nama": k.nama,
        "tingkat": k.tingkat,
        "pemilik": k.pemilik,
        "lingkup": match k.lingkup {
            Lingkup::Kabupaten => "kabupaten",
            Lingkup::Opd => "opd",
        },
        "kata": { "source": k.kata, "flags": "i" },
    });
    if !k.kode.is_empty() {
        o["kode"] = json!(k.kode);
    }
    o
}

fn run(input: &Value) -> Value {
    let a = input["args"].as_array().unwrap();
    match input["fn"].as_str().unwrap() {
        "daftar" => usize::try_from(a[0].as_i64().unwrap())
            .ok()
            .and_then(|i| KEBUTUHAN.get(i))
            .map_or(Value::Null, baris),
        "cocok" => KEBUTUHAN
            .iter()
            .find(|k| k.id == a[0].as_str().unwrap())
            .map_or(Value::Null, |k| cocok(k, a[1].as_str().unwrap()).into()),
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
fn kebutuhan_matches_oracle() {
    let cases = cases();
    let all = parsed(&cases);
    let mut failures = Vec::new();
    for (line, input, expected) in &all {
        let got = run(input);
        if *expected != got {
            failures.push(format!("{line}\n    got {got}"));
        }
    }
    println!("kebutuhan: {} cases compared", all.len());
    assert!(!all.is_empty(), "no cases read");
    assert!(
        failures.is_empty(),
        "{} of {count} cases differ:\n{}",
        failures.len(),
        failures.join("\n"),
        count = all.len()
    );
}

/// Every row is compared, and every pattern is seen both matching and not matching.
#[test]
fn every_row_and_pattern_is_covered() {
    let cases = cases();
    let all = parsed(&cases);
    for (i, k) in KEBUTUHAN.iter().enumerate() {
        assert!(
            all.iter()
                .any(|(_, input, _)| input["fn"] == "daftar" && input["args"][0] == json!(i)),
            "no daftar case for row {i}"
        );
        for hasil in [true, false] {
            assert!(
                all.iter().any(|(_, input, expected)| input["fn"] == "cocok"
                    && input["args"][0] == k.id
                    && *expected == json!(hasil)),
                "no cocok case giving {hasil} for {}",
                k.id
            );
        }
    }
}
