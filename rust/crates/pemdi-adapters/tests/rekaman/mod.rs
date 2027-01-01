//! Pemutar rekaman oracle (`tests/rekaman/<modul>/*.json`, docs/port/README.md §2).
//!
//! `putar` menyalakan server lokal yang menjawab `upstream` berurutan, menjalankan klien terhadap
//! alamatnya, lalu mengembalikan selisih permintaan dan hasil. Klien menerima base URL
//! `http://127.0.0.1:<port>` dan mengembalikan `keluar`, atau `{"galat":{"jenis","status"}}`.
#![allow(dead_code, reason = "tiap berkas test memakai sebagian dari modul ini")]

use std::collections::{BTreeMap, BTreeSet};
use std::future::Future;
use std::io::{Read, Write};
use std::net::TcpStream;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use axum::body::{to_bytes, Body};
use axum::extract::{Request, State};
use axum::response::Response;
use axum::Router;
use serde_json::{json, Value};

const DIHILANGKAN: &str = "<dihilangkan>";
const BOUNDARY: &str = "<batas>";
const HEADER_RAHASIA: [&str; 4] = ["cookie", "authorization", "x-opencode-session", "x-tenant"];
/// Header yang dibandingkan dua arah. Yang lain (host, accept, content-length) milik pustaka HTTP.
const HEADER_DIBANDINGKAN: [&str; 6] = [
    "content-type",
    "user-agent",
    "cookie",
    "authorization",
    "x-opencode-session",
    "x-tenant",
];
const KUNCI_RAHASIA: [&str; 10] = [
    "email",
    "password",
    "passwd",
    "sandi",
    "secret",
    "token",
    "access_token",
    "refresh_token",
    "api_key",
    "apikey",
];

#[derive(Debug, Clone)]
pub struct Rekaman {
    pub nama: String,
    /// `{"fn", "args"}`: fungsi lama yang dipanggil.
    pub masuk: Value,
    pub upstream: Vec<Value>,
    pub keluar: Value,
}

/// Semua rekaman satu modul. Gagal bila kasus wajib hilang atau ada yang belum diredaksi.
pub fn muat(modul: &str, wajib: &[&str]) -> Vec<Rekaman> {
    let dir = format!(
        "{}/../../../tests/rekaman/{modul}",
        env!("CARGO_MANIFEST_DIR")
    );
    let mut berkas: Vec<_> = std::fs::read_dir(&dir)
        .unwrap_or_else(|e| panic!("tidak dapat membaca {dir}: {e}"))
        .map(|f| f.unwrap().path())
        .collect();
    berkas.sort();
    let semua: Vec<Rekaman> = berkas
        .iter()
        .map(|path| {
            let isi: Value = serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap();
            let rekaman = baca(&isi).unwrap_or_else(|e| panic!("{}: {e}", path.display()));
            assert_eq!(path.file_stem().unwrap().to_str(), Some(&*rekaman.nama));
            rekaman
        })
        .collect();
    for w in wajib {
        assert!(
            semua.iter().any(|r| r.nama == *w),
            "{modul}: kasus wajib {w} tidak ada"
        );
    }
    println!("{modul}: {} rekaman ({} wajib)", semua.len(), wajib.len());
    semua
}

pub fn baca(isi: &Value) -> Result<Rekaman, String> {
    let masalah = masalah_redaksi(isi);
    if !masalah.is_empty() {
        return Err(format!("belum diredaksi: {}", masalah.join("; ")));
    }
    let upstream = isi["upstream"].as_array().ok_or("upstream hilang")?.clone();
    if upstream.iter().any(|p| p["dipotong"] == json!(true)) {
        return Err("responseBody dipotong, tidak dapat diputar ulang".into());
    }
    if isi["sumber"].as_str().is_none_or(str::is_empty) {
        return Err("sumber hilang".into());
    }
    Ok(Rekaman {
        nama: isi["nama"].as_str().ok_or("nama hilang")?.into(),
        masuk: isi["masuk"].clone(),
        upstream,
        keluar: isi.get("keluar").ok_or("keluar hilang")?.clone(),
    })
}

/// Pemeriksaan saat membaca; pasangannya saat menulis ada di `scripts/oracle/rekaman.ts`.
fn masalah_redaksi(isi: &Value) -> Vec<String> {
    let mut masalah = Vec::new();
    for p in isi["upstream"].as_array().into_iter().flatten() {
        for sisi in ["requestHeaders", "responseHeaders"] {
            for (nama, nilai) in p[sisi].as_object().into_iter().flatten() {
                let nama = nama.to_lowercase();
                let bersih = if nama == "set-cookie" {
                    daftar(nilai).iter().all(|c| {
                        c.split(';')
                            .next()
                            .and_then(|pasangan| pasangan.split_once('='))
                            .is_some_and(|(_, v)| v == DIHILANGKAN)
                    })
                } else if nama == "cookie" {
                    nilai.as_str().is_some_and(|c| {
                        c.split("; ").all(|pasangan| {
                            pasangan
                                .split_once('=')
                                .is_some_and(|(_, v)| v == DIHILANGKAN)
                        })
                    })
                } else if nama == "authorization" {
                    nilai
                        .as_str()
                        .is_some_and(|a| a.strip_prefix("Bearer ").unwrap_or(a) == DIHILANGKAN)
                } else {
                    !HEADER_RAHASIA.contains(&&*nama) || nilai == DIHILANGKAN
                };
                if !bersih {
                    masalah.push(format!("header {nama}"));
                }
            }
        }
    }
    periksa_teks(isi, &mut masalah);
    masalah
}

fn periksa_teks(v: &Value, masalah: &mut Vec<String>) {
    match v {
        Value::String(s) => {
            let kecil = s.to_lowercase();
            for awalan in ["bearer ", "lh_session="] {
                if kecil
                    .split(awalan)
                    .skip(1)
                    .any(|sisa| !sisa.starts_with(DIHILANGKAN))
                {
                    masalah.push(format!("pola {awalan}"));
                }
            }
            if s.contains("eyJ") || s.contains("oc_sk_") {
                masalah.push("pola token".into());
            }
            // Badan permintaan dan respons adalah JSON di dalam string.
            if let Ok(dalam @ (Value::Object(_) | Value::Array(_))) = serde_json::from_str(s) {
                periksa_teks(&dalam, masalah);
            }
        }
        Value::Array(a) => a.iter().for_each(|x| periksa_teks(x, masalah)),
        Value::Object(o) => {
            for (k, x) in o {
                if KUNCI_RAHASIA.contains(&&*k.to_lowercase())
                    && x.as_str().is_some_and(|s| s != DIHILANGKAN)
                {
                    masalah.push(format!("isian {k}"));
                }
                periksa_teks(x, masalah);
            }
        }
        _ => {}
    }
}

/// Header rekaman: satu string, atau daftar untuk `set-cookie`.
fn daftar(v: &Value) -> Vec<String> {
    match v {
        Value::Array(a) => a
            .iter()
            .filter_map(|x| x.as_str().map(Into::into))
            .collect(),
        _ => v.as_str().map(Into::into).into_iter().collect(),
    }
}

struct Diterima {
    method: String,
    path: String,
    headers: BTreeMap<String, String>,
    badan: String,
}

struct Server {
    upstream: Vec<Value>,
    diterima: Mutex<Vec<Diterima>>,
}

async fn jawab(State(server): State<Arc<Server>>, req: Request) -> Response {
    let (kepala, badan) = req.into_parts();
    let badan = to_bytes(badan, usize::MAX).await.unwrap();
    let diterima = Diterima {
        method: kepala.method.to_string(),
        path: kepala.uri.to_string(),
        headers: kepala
            .headers
            .iter()
            .map(|(k, v)| {
                (
                    k.to_string(),
                    String::from_utf8_lossy(v.as_bytes()).into_owned(),
                )
            })
            .collect(),
        badan: String::from_utf8_lossy(&badan).into_owned(),
    };
    let ke = {
        let mut semua = server.diterima.lock().unwrap();
        semua.push(diterima);
        semua.len() - 1
    };
    let Some(p) = server.upstream.get(ke) else {
        return Response::builder()
            .status(500)
            .body(Body::from("rekaman habis"))
            .unwrap();
    };
    if p["galat"] == "koneksi" {
        // Handler axum tidak bisa gagal; menghentikan task koneksi memutus soket tanpa respons.
        std::panic::resume_unwind(Box::new("koneksi diputus sesuai rekaman"));
    }
    let mut respons =
        Response::builder().status(u16::try_from(p["status"].as_u64().unwrap()).unwrap());
    for (nama, nilai) in p["responseHeaders"].as_object().into_iter().flatten() {
        for v in daftar(nilai) {
            respons = respons.header(nama, v);
        }
    }
    respons
        .body(Body::from(
            p["responseBody"].as_str().unwrap_or("").to_owned(),
        ))
        .unwrap()
}

/// Menjalankan `klien` terhadap rekaman. Daftar kosong berarti permintaan dan hasilnya sama.
pub async fn putar<F, Fut>(rekaman: &Rekaman, klien: F) -> Vec<String>
where
    F: FnOnce(String) -> Fut,
    Fut: Future<Output = Value>,
{
    let server = Arc::new(Server {
        upstream: rekaman.upstream.clone(),
        diterima: Mutex::new(Vec::new()),
    });
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let alamat = listener.local_addr().unwrap().to_string();
    let app = Router::new()
        .fallback(jawab)
        .with_state(Arc::clone(&server));
    let layanan = tokio::spawn(async move { axum::serve(listener, app).await });
    let keluar = klien(format!("http://{alamat}")).await;
    layanan.abort();

    let mut beda = Vec::new();
    let diterima = server.diterima.lock().unwrap();
    if diterima.len() != rekaman.upstream.len() {
        beda.push(format!(
            "jumlah permintaan: harap {}, dapat {}",
            rekaman.upstream.len(),
            diterima.len()
        ));
    }
    for (i, (harap, dapat)) in rekaman.upstream.iter().zip(diterima.iter()).enumerate() {
        banding_permintaan(&format!("permintaan[{i}]"), harap, dapat, &mut beda);
        if dapat.headers.get("host") != Some(&alamat) {
            beda.push(format!("permintaan[{i}].host: bukan {alamat}"));
        }
    }
    banding("keluar", &rekaman.keluar, &keluar, &mut beda);
    beda
}

fn banding_permintaan(jalur: &str, harap: &Value, dapat: &Diterima, beda: &mut Vec<String>) {
    for (nama, h, d) in [
        ("method", &harap["method"], &dapat.method),
        ("path", &harap["path"], &dapat.path),
    ] {
        if h != d {
            beda.push(format!("{jalur}.{nama}: harap {h}, dapat {d:?}"));
        }
    }

    let (headers, badan) = tanpa_boundary(dapat);
    let kosong = serde_json::Map::new();
    let harap_headers = harap["requestHeaders"].as_object().unwrap_or(&kosong);
    let nama_header: BTreeSet<&str> = harap_headers
        .keys()
        .map(String::as_str)
        .chain(HEADER_DIBANDINGKAN)
        .collect();
    for nama in nama_header {
        let h = harap_headers.get(nama).unwrap_or(&Value::Null);
        if let (Some(h), Some(d)) = (h.as_str(), headers.get(nama)) {
            if cocok_selain_rahasia(h, d) {
                continue;
            }
        }
        let d = headers.get(nama).map_or(Value::Null, |v| json!(v));
        banding(&format!("{jalur}.header.{nama}"), h, &d, beda);
    }

    let jalur = format!("{jalur}.badan");
    let harap_badan = harap["requestBody"].as_str().unwrap_or("");
    if let (Some(h), Some(d)) = (bagian(harap_badan), bagian(&badan)) {
        banding(&jalur, &h, &d, beda);
    } else {
        let nilai = |s: &str| serde_json::from_str(s).unwrap_or_else(|_| json!(s));
        banding(&jalur, &nilai(harap_badan), &nilai(&badan), beda);
    }
}

/// `lh_session=<dihilangkan>` dan `Bearer <dihilangkan>`: awalannya harus sama, rahasianya bebas
/// asal tidak kosong dan bukan cookie tambahan.
fn cocok_selain_rahasia(harap: &str, dapat: &str) -> bool {
    harap
        .strip_suffix(DIHILANGKAN)
        .and_then(|awalan| dapat.strip_prefix(awalan))
        .is_some_and(|sisa| !sisa.is_empty() && !sisa.contains(';'))
}

/// Boundary multipart acak di tiap permintaan; rekaman menyimpan penandanya.
fn tanpa_boundary(d: &Diterima) -> (BTreeMap<String, String>, String) {
    let mut headers = d.headers.clone();
    let Some((_, boundary)) = d
        .headers
        .get("content-type")
        .filter(|t| t.starts_with("multipart/form-data"))
        .and_then(|t| t.split_once("boundary="))
    else {
        return (headers, d.badan.clone());
    };
    headers.insert(
        "content-type".into(),
        format!("multipart/form-data; boundary={BOUNDARY}"),
    );
    (
        headers,
        d.badan.replace(boundary.trim_matches('"'), BOUNDARY),
    )
}

/// Badan multipart sebagai `[{"header": {..}, "isi": ".."}]`, supaya urutan dan kapital header
/// bagian tidak ikut dibandingkan. `None` bila bukan multipart.
fn bagian(badan: &str) -> Option<Value> {
    let pembatas = format!("--{BOUNDARY}");
    if !badan.starts_with(&pembatas) {
        return None;
    }
    let semua = badan
        .split(&pembatas)
        .skip(1)
        .filter(|b| !b.starts_with("--"))
        .map(|b| {
            let (kepala, isi) = b.split_once("\r\n\r\n").unwrap_or((b, ""));
            let header: serde_json::Map<String, Value> = kepala
                .lines()
                .filter_map(|l| l.split_once(':'))
                .map(|(k, v)| (k.to_lowercase(), json!(v.trim())))
                .collect();
            json!({ "header": header, "isi": isi.strip_suffix("\r\n").unwrap_or(isi) })
        })
        .collect();
    Some(Value::Array(semua))
}

/// Selisih per field. Nilai yang diredaksi cocok dengan string apa pun yang tidak kosong; angka
/// dibandingkan sebagai nilai (differences.md D-2). Urutan kunci objek tidak diperiksa.
fn banding(jalur: &str, harap: &Value, dapat: &Value, beda: &mut Vec<String>) {
    match (harap, dapat) {
        (Value::String(h), Value::String(d)) if h == DIHILANGKAN && !d.is_empty() => {}
        (Value::Number(h), Value::Number(d)) if h.as_f64() == d.as_f64() => {}
        (Value::Object(h), Value::Object(d)) => {
            for k in h.keys().chain(d.keys()).collect::<BTreeSet<_>>() {
                match (h.get(k), d.get(k)) {
                    (Some(x), Some(y)) => banding(&format!("{jalur}.{k}"), x, y, beda),
                    (Some(_), None) => beda.push(format!("{jalur}.{k}: tidak ada")),
                    _ => beda.push(format!("{jalur}.{k}: tidak diharapkan")),
                }
            }
        }
        (Value::Array(h), Value::Array(d)) if h.len() == d.len() => {
            for (i, (x, y)) in h.iter().zip(d).enumerate() {
                banding(&format!("{jalur}[{i}]"), x, y, beda);
            }
        }
        _ if harap == dapat => {}
        _ => beda.push(format!("{jalur}: harap {harap}, dapat {dapat}")),
    }
}

/// Klien sementara sampai adapter ada: mengirim permintaan yang tertulis di `rekaman` apa adanya
/// dan mengembalikan `keluar` miliknya bila server menjawab persis seperti rekaman. Ini menguji
/// pemutar, BUKAN kesamaan adapter Rust dengan TypeScript.
pub async fn kirim_rekaman(base: String, rekaman: Rekaman) -> Value {
    tokio::task::spawn_blocking(move || {
        let salah: Vec<String> = rekaman
            .upstream
            .iter()
            .enumerate()
            .filter_map(|(i, p)| {
                let dapat = kirim(&base, p);
                let harap = respons_rekaman(p);
                (dapat != harap).then(|| format!("respons[{i}]: harap {harap:?}, dapat {dapat:?}"))
            })
            .collect();
        if salah.is_empty() {
            rekaman.keluar
        } else {
            json!({ "responsBerbeda": salah })
        }
    })
    .await
    .unwrap()
}

/// Status, `content-type` dan `set-cookie` (berurutan), badan. `None`: koneksi putus tanpa respons.
type Respons = Option<(u64, Vec<(String, String)>, String)>;

fn respons_rekaman(p: &Value) -> Respons {
    let mut headers: Vec<(String, String)> = p["responseHeaders"]
        .as_object()
        .into_iter()
        .flatten()
        .flat_map(|(k, v)| daftar(v).into_iter().map(|x| (k.clone(), x)))
        .collect();
    headers.sort_by(|a, b| a.0.cmp(&b.0));
    Some((
        p["status"].as_u64()?,
        headers,
        p["responseBody"].as_str().unwrap_or("").into(),
    ))
}

fn kirim(base: &str, p: &Value) -> Respons {
    let alamat = base.strip_prefix("http://").unwrap();
    let boundary = "batas-uji-7f3a";
    let isi = |v: &Value| v.as_str().unwrap_or("").replace(BOUNDARY, boundary);
    let badan = isi(&p["requestBody"]);
    let mut permintaan = format!(
        "{} {} HTTP/1.1\r\nhost: {alamat}\r\nconnection: close\r\ncontent-length: {}\r\n",
        isi(&p["method"]),
        isi(&p["path"]),
        badan.len()
    );
    for (nama, nilai) in p["requestHeaders"].as_object().into_iter().flatten() {
        permintaan.push_str(&format!("{nama}: {}\r\n", isi(nilai)));
    }
    permintaan.push_str("\r\n");
    permintaan.push_str(&badan);

    let mut soket = TcpStream::connect(alamat).unwrap();
    soket
        .set_read_timeout(Some(Duration::from_secs(10)))
        .unwrap();
    soket.write_all(permintaan.as_bytes()).unwrap();
    let mut mentah = Vec::new();
    soket.read_to_end(&mut mentah).ok()?;
    let mentah = String::from_utf8(mentah).unwrap();
    let (kepala, badan) = mentah.split_once("\r\n\r\n")?;
    let mut baris = kepala.lines();
    let status = baris.next()?.split(' ').nth(1)?.parse().ok()?;
    let mut headers: Vec<(String, String)> = baris
        .filter_map(|l| l.split_once(": "))
        .map(|(k, v)| (k.to_lowercase(), v.to_owned()))
        .filter(|(k, _)| k == "content-type" || k == "set-cookie")
        .collect();
    headers.sort_by(|a, b| a.0.cmp(&b.0));
    Some((status, headers, badan.to_owned()))
}

/// Memutar semua rekaman dan gagal dengan daftar selisih per kasus.
pub async fn putar_semua<F, Fut>(semua: &[Rekaman], klien: F)
where
    F: Fn(String, Rekaman) -> Fut,
    Fut: Future<Output = Value>,
{
    let mut gagal = Vec::new();
    for r in semua {
        for beda in putar(r, |base| klien(base, r.clone())).await {
            gagal.push(format!("{}: {beda}", r.nama));
        }
    }
    assert!(gagal.is_empty(), "{}", gagal.join("\n"));
}
