//! Parity with the TypeScript oracle: every line of `tests/parity/kerangka.cases` must give the
//! same value here. Protected path: weaken nothing here to get green (AGENTS.md).
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing,
    reason = "test code"
)]

use pemdi_domain::kerangka::{
    buka_jalur, indikator_dalam, kerangka_urut, ringkas_kerangka, Kerangka, Node,
};
use serde_json::{json, Value};

/// `PARITY_CASES` points at another case file (unseen cases at review, `scripts/oracle/unseen.sh`);
/// by default the committed file is read.
fn cases() -> String {
    let path = std::env::var("PARITY_CASES").unwrap_or_else(|_| {
        concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../../tests/parity/kerangka.cases"
        )
        .to_owned()
    });
    std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("cannot read {path}: {e}"))
}

fn pohon(slug: &Value) -> &'static Kerangka {
    kerangka_urut(true)
        .iter()
        .find(|k| k.slug == slug)
        .unwrap_or_else(|| panic!("no framework {slug}"))
}

/// The nodes in pre-order. A key is absent when the field is `None`, as in TypeScript; `anak` is the
/// number of children.
fn simpul(nodes: &[Node], out: &mut Vec<Value>) {
    for n in nodes {
        let mut o = json!({ "id": n.id, "judul": n.judul, "penjelasan": n.penjelasan });
        let opsional = [
            ("kode", n.kode.map(|x| json!(x))),
            ("bobot", n.bobot.map(|x| json!(x))),
            ("opd", n.opd.map(|x| json!(x))),
            ("indikator", n.indikator.map(|x| json!(x))),
            ("aspek", n.aspek.map(|x| json!(x))),
            ("anak", n.anak.map(|x| json!(x.len()))),
        ];
        for (kunci, nilai) in opsional {
            if let Some(nilai) = nilai {
                o[kunci] = nilai;
            }
        }
        out.push(o);
        simpul(n.anak.unwrap_or_default(), out);
    }
}

fn run(input: &Value) -> Value {
    let a = input["args"].as_array().unwrap();
    let jalur = || -> Vec<&str> {
        let segmen = a[1].as_array().unwrap();
        segmen.iter().map(|s| s.as_str().unwrap()).collect()
    };
    match input["fn"].as_str().unwrap() {
        "urut" => kerangka_urut(a[0].as_bool().unwrap())
            .iter()
            .map(|k| k.slug)
            .collect(),
        "pohon" => {
            let k = pohon(&a[0]);
            let mut nodes = Vec::new();
            simpul(k.anak, &mut nodes);
            json!({
                "slug": k.slug,
                "judul": k.judul,
                "dasar": k.dasar,
                "deskripsi": k.deskripsi,
                "simpul": nodes,
            })
        }
        "ringkas" => {
            let r = ringkas_kerangka(pohon(&a[0]));
            json!({ "total": r.total, "daun": r.daun, "kelompok": r.kelompok, "kedalaman": r.kedalaman })
        }
        "jalur" => {
            let j = buka_jalur(pohon(&a[0]).anak, &jalur());
            let singkat = |n: &Node| json!([n.id, n.judul]);
            json!({
                "jejak": j.jejak.iter().map(|n| singkat(n)).collect::<Vec<_>>(),
                "node": j.node.map(singkat),
                "ketemu": j.ketemu,
            })
        }
        "indikatorDalam" => {
            let akar = pohon(&a[0]).anak;
            let j = buka_jalur(akar, &jalur());
            if j.ketemu {
                json!(indikator_dalam(j.node.map_or(akar, std::slice::from_ref)))
            } else {
                Value::Null
            }
        }
        other => panic!("no Rust port for {other}"),
    }
}

/// Numbers compare by value (docs/port/differences.md, D-2).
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

/// A whole tree is one line of up to 200 KB, so name the first node that differs instead.
fn beda(input: &Value, expected: &Value, got: &Value) -> String {
    let (Some(a), Some(b)) = (expected["simpul"].as_array(), got["simpul"].as_array()) else {
        return format!("{input}\n    expected {expected}\n    got      {got}");
    };
    match a.iter().zip(b).position(|(x, y)| !same(x, y)) {
        Some(i) => format!(
            "{input} node {i}\n    expected {}\n    got      {}",
            a[i], b[i]
        ),
        None => format!(
            "{input}: {} nodes expected, {} got, or the framework's own text differs",
            a.len(),
            b.len()
        ),
    }
}

/// Non-comment lines as (input, expected).
fn parsed(cases: &str) -> Vec<(Value, Value)> {
    cases
        .lines()
        .filter(|l| !l.starts_with('#') && !l.trim().is_empty())
        .map(|line| {
            let (input, expected) = line.split_once(" => ").expect("case line has ' => '");
            (
                serde_json::from_str(input).unwrap(),
                serde_json::from_str(expected).unwrap(),
            )
        })
        .collect()
}

#[test]
fn kerangka_matches_oracle() {
    let all = parsed(&cases());
    let mut failures = Vec::new();
    for (input, expected) in &all {
        let got = run(input);
        if !same(expected, &got) {
            failures.push(beda(input, expected, &got));
        }
    }
    println!("kerangka: {} cases compared", all.len());
    assert!(!all.is_empty(), "no cases read");
    assert!(
        failures.is_empty(),
        "{} of {count} cases differ:\n{}",
        failures.len(),
        failures.join("\n"),
        count = all.len()
    );
}

/// Every tree is compared whole: its dump has as many nodes as `ringkasKerangka` counts, and the
/// path of every node is a case.
#[test]
fn every_node_is_covered() {
    let all = parsed(&cases());
    let hasil = |fungsi: &str, slug: &str| -> Vec<&Value> {
        all.iter()
            .filter(|(i, _)| i["fn"] == fungsi && i["args"][0] == slug)
            .map(|(_, e)| e)
            .collect()
    };
    for k in kerangka_urut(true) {
        let total = ringkas_kerangka(k).total;
        let oracle = hasil("ringkas", k.slug)[0]["total"].as_u64().unwrap();
        let dump = hasil("pohon", k.slug)[0]["simpul"]
            .as_array()
            .unwrap()
            .len();
        println!(
            "{}: {total} nodes, ringkasKerangka {oracle}, dump {dump}",
            k.slug
        );
        assert_eq!((total as u64, total), (oracle, dump), "{}", k.slug);

        let jalur = hasil("jalur", k.slug);
        let ketemu: std::collections::HashSet<String> = jalur
            .iter()
            .filter(|e| e["ketemu"] == true && !e["node"].is_null())
            .map(|e| e["jejak"].to_string())
            .collect();
        assert_eq!(ketemu.len(), total, "{}: paths found", k.slug);
        assert!(
            jalur.iter().any(|e| e["ketemu"] == false),
            "{}: no 404",
            k.slug
        );
    }
}
