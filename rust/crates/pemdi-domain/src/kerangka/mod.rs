//! Port of `src/lib/kerangka.ts` and `src/data/kerangka/`: the indicator trees behind the framework
//! pages (Makro, SPM, PROSN, Indeks Pemdi) and the lookups on them. A tree nests without a fixed
//! depth: level 1 is a group, its children are the indicators, and so on.

use std::collections::BTreeSet;

#[rustfmt::skip]
mod data;

pub use data::{MAKRO, PEMDI, PROSN, SPM};

/// One node. An `Option` is `None` where the TypeScript key is missing, which for the two lists is
/// not the same as an empty list.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Node {
    /// Stable slug, unique among its siblings only; it is the URL segment.
    pub id: &'static str,
    pub kode: Option<&'static str>,
    pub judul: &'static str,
    pub penjelasan: &'static str,
    /// A share of 1 (0.05 = 5%).
    pub bobot: Option<f64>,
    /// OPDs that are likely involved.
    pub opd: Option<&'static [&'static str]>,
    /// Number of the Indeks Pemdi indicator this node maps to.
    pub indikator: Option<u8>,
    /// Number of the Indeks Pemdi aspect this node is.
    pub aspek: Option<u8>,
    pub anak: Option<&'static [Node]>,
}

/// One framework.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Kerangka {
    pub slug: &'static str,
    pub judul: &'static str,
    /// Legal basis or source file.
    pub dasar: &'static str,
    pub deskripsi: &'static str,
    pub anak: &'static [Node],
}

/// The frameworks in display order. PROSN is included only when the caller shows it
/// (`TAMPIL_PROSN` in `src/lib/fitur.ts`).
pub fn kerangka_urut(tampil_prosn: bool) -> &'static [Kerangka] {
    static DENGAN_PROSN: [Kerangka; 4] = [MAKRO, SPM, PROSN, PEMDI];
    static TANPA_PROSN: [Kerangka; 3] = [MAKRO, SPM, PEMDI];
    if tampil_prosn {
        &DENGAN_PROSN
    } else {
        &TANPA_PROSN
    }
}

/// How many nodes a tree has, how many are leaves or groups, and how deep it goes.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct RingkasKerangka {
    pub total: usize,
    pub daun: usize,
    pub kelompok: usize,
    pub kedalaman: usize,
}

pub fn ringkas_kerangka(k: &Kerangka) -> RingkasKerangka {
    fn jalan(nodes: &[Node], kedalaman: usize, r: &mut RingkasKerangka) {
        for n in nodes {
            r.total += 1;
            r.kedalaman = r.kedalaman.max(kedalaman);
            match n.anak {
                Some(anak) if !anak.is_empty() => {
                    r.kelompok += 1;
                    jalan(anak, kedalaman + 1, r);
                }
                _ => r.daun += 1,
            }
        }
    }
    let mut r = RingkasKerangka::default();
    jalan(k.anak, 1, &mut r);
    r
}

/// The result of following a path of ids.
#[derive(Debug, Clone, PartialEq)]
pub struct Jalur<'a> {
    /// The nodes passed, up to the first unknown segment.
    pub jejak: Vec<&'a Node>,
    /// The node at the end; `None` for the empty path and for an unknown one.
    pub node: Option<&'a Node>,
    /// False when a segment is unknown, so a caller can turn a stale link into a 404.
    pub ketemu: bool,
}

/// Follows a path of ids down from `akar`. Ids are compared exactly, upper and lower case included.
pub fn buka_jalur<'a>(akar: &'a [Node], jalur: &[&str]) -> Jalur<'a> {
    let mut nodes = akar;
    let mut jejak = Vec::new();
    for id in jalur {
        let Some(n) = nodes.iter().find(|n| n.id == *id) else {
            return Jalur {
                jejak,
                node: None,
                ketemu: false,
            };
        };
        jejak.push(n);
        nodes = n.anak.unwrap_or_default();
    }
    let node = jejak.last().copied();
    Jalur {
        jejak,
        node,
        ketemu: true,
    }
}

/// Every Indeks Pemdi indicator number at or below these nodes, ascending and without repeats.
pub fn indikator_dalam(nodes: &[Node]) -> Vec<u8> {
    fn jalan(nodes: &[Node], out: &mut BTreeSet<u8>) {
        for n in nodes {
            out.extend(n.indikator);
            jalan(n.anak.unwrap_or_default(), out);
        }
    }
    let mut out = BTreeSet::new();
    jalan(nodes, &mut out);
    out.into_iter().collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    // `src/data/kerangka/index.ts` fixes the switch at build time, so the oracle can only show one
    // of these two lists.
    #[test]
    fn prosn_appears_third_and_only_when_shown() {
        let slug = |t| kerangka_urut(t).iter().map(|k| k.slug).collect::<Vec<_>>();
        assert_eq!(slug(false), ["makro", "spm", "pemdi"]);
        assert_eq!(slug(true), ["makro", "spm", "prosn", "pemdi"]);
    }
}
