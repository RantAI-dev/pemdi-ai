//! Pemutar rekaman harus gagal bila permintaan, hasil, atau redaksinya salah.
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing,
    reason = "test code"
)]

mod rekaman;

use rekaman::{baca, kirim_rekaman, muat, putar, Rekaman};
use serde_json::{json, Value};

fn ambil(modul: &str, nama: &str) -> Rekaman {
    muat(modul, &[nama])
        .into_iter()
        .find(|r| r.nama == nama)
        .unwrap()
}

/// Selisih bila klien mengirim rekaman yang diubah sementara server memegang yang asli.
async fn selisih(asli: &Rekaman, ubah: impl FnOnce(&mut Rekaman)) -> Vec<String> {
    let mut lain = asli.clone();
    ubah(&mut lain);
    putar(asli, |base| kirim_rekaman(base, lain)).await
}

fn hapus_header(r: &mut Rekaman, ke: usize, nama: &str) {
    r.upstream[ke]["requestHeaders"]
        .as_object_mut()
        .unwrap()
        .remove(nama)
        .unwrap();
}

fn ganti_badan(r: &mut Rekaman, ke: usize, dari: &str, jadi: &str) {
    let badan = r.upstream[ke]["requestBody"].as_str().unwrap();
    assert!(badan.contains(dari));
    r.upstream[ke]["requestBody"] = json!(badan.replace(dari, jadi));
}

#[tokio::test(flavor = "multi_thread")]
async fn selisih_permintaan_dan_hasil_terdeteksi() {
    let q = ambil("lakehouse", "query-ok");
    assert_eq!(selisih(&q, |_| {}).await, Vec::<String>::new());

    let kasus: Vec<(&str, Vec<String>)> = vec![
        (
            "permintaan[1].method:",
            selisih(&q, |r| r.upstream[1]["method"] = json!("PUT")).await,
        ),
        (
            "permintaan[1].path:",
            selisih(&q, |r| r.upstream[1]["path"] = json!("/api/query/run?x=1")).await,
        ),
        (
            "permintaan[1].badan.sql:",
            selisih(&q, |r| ganti_badan(r, 1, "LIMIT 2", "LIMIT 3")).await,
        ),
        (
            "permintaan[0].badan.password:",
            selisih(&q, |r| {
                ganti_badan(r, 0, r#""password":"<dihilangkan>""#, r#""password":"""#);
            })
            .await,
        ),
        (
            "permintaan[1].header.cookie:",
            selisih(&q, |r| hapus_header(r, 1, "cookie")).await,
        ),
        (
            "permintaan[1].header.cookie:",
            selisih(&q, |r| {
                r.upstream[1]["requestHeaders"]["cookie"] = json!("tema=gelap");
            })
            .await,
        ),
        (
            "permintaan[1].header.cookie:",
            selisih(&q, |r| {
                r.upstream[1]["requestHeaders"]["cookie"] = json!("lh_session=a; tema=gelap");
            })
            .await,
        ),
        (
            "permintaan[1].header.x-tenant:",
            selisih(&q, |r| {
                r.upstream[1]["requestHeaders"]["x-tenant"] = json!("penyewa");
            })
            .await,
        ),
        (
            "keluar.rows[0].jumlah:",
            selisih(&q, |r| r.keluar["rows"][0]["jumlah"] = json!(12.6)).await,
        ),
    ];
    for (jalur, beda) in kasus {
        assert_eq!(beda.len(), 1, "{jalur} {beda:?}");
        assert!(beda[0].starts_with(jalur), "{jalur} {beda:?}");
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn jumlah_dan_urutan_permintaan_terdeteksi() {
    let q = ambil("lakehouse", "query-ok");
    let kurang = selisih(&q, |r| {
        r.upstream.pop();
    })
    .await;
    assert_eq!(kurang, ["jumlah permintaan: harap 2, dapat 1"]);
    let lebih = selisih(&q, |r| r.upstream.push(r.upstream[1].clone())).await;
    assert_eq!(lebih[0], "jumlah permintaan: harap 2, dapat 3");
    let tertukar = selisih(&q, |r| r.upstream.swap(0, 1)).await;
    assert!(tertukar
        .iter()
        .any(|b| b.starts_with("permintaan[0].path:")));
}

#[tokio::test(flavor = "multi_thread")]
async fn multipart_dan_header_llm_dibandingkan() {
    let u = ambil("lakehouse", "unggah-multipart");
    let nama = selisih(&u, |r| ganti_badan(r, 1, "contoh.csv", "lain.csv")).await;
    assert_eq!(nama.len(), 1);
    assert!(nama[0].starts_with("permintaan[1].badan[0].header.content-disposition:"));
    let isi = selisih(&u, |r| ganti_badan(r, 1, "A-2,20", "A-2,21")).await;
    assert_eq!(isi.len(), 1);
    assert!(isi[0].starts_with("permintaan[1].badan[0].isi:"));

    let l = ambil("llm", "terpotong-length");
    let token = selisih(&l, |r| ganti_badan(r, 1, "1000", "500")).await;
    assert_eq!(
        token,
        ["permintaan[1].badan.max_tokens: harap 1000, dapat 500"]
    );
    let agen = selisih(&l, |r| hapus_header(r, 0, "user-agent")).await;
    assert_eq!(agen.len(), 1);
    assert!(agen[0].starts_with("permintaan[0].header.user-agent:"));
    let skema = selisih(&l, |r| {
        r.upstream[0]["requestHeaders"]["authorization"] = json!("kunci");
    })
    .await;
    assert_eq!(skema.len(), 1);
    assert!(skema[0].starts_with("permintaan[0].header.authorization:"));
}

#[test]
fn rekaman_yang_belum_diredaksi_atau_terpotong_ditolak() {
    let q = ambil("lakehouse", "query-ok");
    let asli = json!({
        "nama": q.nama, "sumber": "sintetis", "masuk": q.masuk, "upstream": q.upstream, "keluar": q.keluar,
    });
    assert!(baca(&asli).is_ok());
    let jwt = format!("ey{}.palsu", "JhbGciOi");
    let kasus: [(&str, Value, &str); 8] = [
        (
            "/upstream/1/requestHeaders/cookie",
            json!("lh_session=palsu"),
            "header cookie",
        ),
        (
            "/upstream/0/responseHeaders/set-cookie",
            json!(["lain=nilai; Path=/"]),
            "header set-cookie",
        ),
        (
            "/upstream/0/requestBody",
            json!(r#"{"email":"a@contoh.invalid"}"#),
            "isian email",
        ),
        (
            "/upstream/1/responseBody",
            json!("Bearer palsu"),
            "pola bearer",
        ),
        (
            "/upstream/1/responseBody",
            json!("x lh_session=palsu"),
            "pola lh_session",
        ),
        ("/keluar", json!({ "a": jwt }), "pola token"),
        ("/keluar", json!({ "token": "palsu" }), "isian token"),
        ("/upstream/1", json!({ "dipotong": true }), "dipotong"),
    ];
    for (jalur, nilai, pesan) in kasus {
        let mut r = asli.clone();
        *r.pointer_mut(jalur).unwrap() = nilai;
        let galat = baca(&r).unwrap_err();
        assert!(galat.contains(pesan), "{jalur}: {galat}");
    }
}
