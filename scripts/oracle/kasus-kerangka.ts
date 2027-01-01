/**
 * Inputs for the `kerangka` module: each tree whole, the path of every node, and broken paths built
 * from real ones, because `bukaJalur` decides which framework links are a 404.
 */
import { makro } from "../../src/data/kerangka/makro";
import { pemdi } from "../../src/data/kerangka/pemdi";
import { prosn } from "../../src/data/kerangka/prosn";
import { spm } from "../../src/data/kerangka/spm";
import { TAMPIL_PROSN } from "../../src/lib/fitur";
import type { KerangkaNode } from "../../src/lib/kerangka";

type Kasus = { fn: string; args: unknown[] };

const semuaJalur = (nodes: KerangkaNode[], atas: string[] = []): string[][] =>
  nodes.flatMap((n) => [[...atas, n.id], ...semuaJalur(n.anak ?? [], [...atas, n.id])]);

export function kasusKerangka(rnd: () => number): Kasus[] {
  const acak = (n: number) => Math.floor(rnd() * n);
  const pick = <T>(xs: T[]): T => xs[acak(xs.length)] as T;
  const ganti = (j: string[], i: number, f: (id: string) => string) => j.map((id, x) => (x === i ? f(id) : id));

  const pohon = [makro, spm, prosn, pemdi].map((k) => ({ slug: k.slug, jalur: semuaJalur(k.anak) }));
  const segmen = pohon.flatMap((p) => p.jalur.map((j) => j[j.length - 1] as string));
  const ASING = ["tidak-ada", "", " ", "0", "constructor", "é", "indikator-21"];

  const rows: Kasus[] = [{ fn: "urut", args: [TAMPIL_PROSN] }];
  for (const { slug, jalur } of pohon) {
    rows.push({ fn: "pohon", args: [slug] }, { fn: "ringkas", args: [slug] });
    const keduanya = (j: string[]) => rows.push({ fn: "jalur", args: [slug, j] }, { fn: "indikatorDalam", args: [slug, j] });

    keduanya([]);
    for (const j of jalur) rows.push({ fn: "jalur", args: [slug, j] });
    // Only Pemdi nodes carry indicator numbers; elsewhere a few paths show the list is empty.
    for (const j of slug === "pemdi" ? jalur : [pick(jalur), pick(jalur), pick(jalur)]) rows.push({ fn: "indikatorDalam", args: [slug, j] });

    const terdalam = Math.max(...jalur.map((j) => j.length));
    for (let dalam = 1; dalam <= terdalam; dalam++) {
      const setingkat = jalur.filter((j) => j.length === dalam);
      for (let ulang = 0; ulang < 3; ulang++) {
        const j = pick(setingkat);
        const akhir = j[j.length - 1] as string;
        // An unknown segment, and a wrong-case or padded one, at every position.
        for (let i = 0; i < dalam; i++) {
          keduanya(ganti(j, i, () => pick(ASING)));
          keduanya(ganti(j, i, (id) => id.toUpperCase()));
          keduanya(ganti(j, i, (id) => pick([`${id} `, ` ${id}`, id.slice(0, -1), `${id}-`, `${id}/`])));
          // A real id from anywhere: often one that exists, but not under this parent.
          keduanya(ganti(j, i, () => pick(segmen)));
        }
        // Past the end: unknown, the last id again, or a real id. Below a leaf all must fail.
        for (const lebih of [pick(ASING), akhir, pick(segmen)]) keduanya([...j, lebih]);
        keduanya([...j, ...j]);
        keduanya(j.slice(1));
        keduanya([...j].reverse());
      }
    }
    // A path of another framework.
    for (const lain of pohon) if (lain.slug !== slug) keduanya(pick(lain.jalur));
  }
  return rows;
}
