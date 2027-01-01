/**
 * Inputs for the `kebutuhan` module: every catalogue row, and texts for every pattern of
 * src/data/kebutuhan.ts aimed at where JavaScript and Rust regexes differ (`\b`, case folding, what
 * `.` skips, how `.{0,N}` counts). The patterns are expanded into the phrases they accept, so each
 * alternative is exercised.
 */
import { KEBUTUHAN } from "../../src/data/kebutuhan";

type Kasus = { fn: string; args: unknown[] };
/** A phrase cut at its `.{0,N}` gaps: `bagian[i]`, then up to `celah[i]` characters, then `bagian[i + 1]`. */
type Frasa = { bagian: string[]; celah: number[] };

const sambung = (a: Frasa, b: Frasa): Frasa => ({
  bagian: [...a.bagian.slice(0, -1), (a.bagian[a.bagian.length - 1] ?? "") + (b.bagian[0] ?? ""), ...b.bagian.slice(1)],
  celah: [...a.celah, ...b.celah],
});
const teks = (t: string): Frasa => ({ bagian: [t], celah: [] });

/** Every phrase a pattern accepts. Knows only the syntax the catalogue uses. */
function frasa(pola: string): Frasa[] {
  let i = 0;
  const atom = (): Frasa[] => {
    const c = pola[i++] ?? "";
    if (c === "(") {
      const isi = pilihan();
      i++; // ")"
      return isi;
    }
    if (c === "\\") {
      i++; // "b": a boundary adds no text
      return [teks("")];
    }
    if (c === ".") {
      const m = /^\{0,(\d+)\}/.exec(pola.slice(i));
      if (!m) throw new Error(`kasus-kebutuhan: bare "." in ${pola}`);
      i += m[0].length;
      return [{ bagian: ["", ""], celah: [Number(m[1])] }];
    }
    if (c === "[") {
      const akhir = pola.indexOf("]", i);
      const isi = [...pola.slice(i, akhir)].map(teks);
      i = akhir + 1;
      return isi;
    }
    return [teks(c)];
  };
  const urutan = (): Frasa[] => {
    let acc = [teks("")];
    while (i < pola.length && pola[i] !== "|" && pola[i] !== ")") {
      let a = atom();
      if (pola[i] === "?") {
        i++;
        a = [...a, teks("")];
      }
      acc = acc.flatMap((x) => a.map((y) => sambung(x, y)));
    }
    return acc;
  };
  const pilihan = (): Frasa[] => {
    const acc = urutan();
    while (pola[i] === "|") {
      i++;
      acc.push(...urutan());
    }
    return acc;
  };
  return pilihan();
}

// `.` skips only \n, \r, U+2028 and U+2029 in JavaScript; the others here must count as characters.
const PUTUS = ["\n", "\r", "\r\n", "\u2028", "\u2029", "\u0085", "\v", "\f", "\0", "\u00a0", "\ufeff"];
// Next to a phrase: word characters in JavaScript, then ones that only Unicode calls a letter, digit
// or mark, then plain separators.
const TETANGGA = ["a", "Z", "7", "_", "é", "ß", "\u017f", "\u212a", "\u0131", "م", "字", "٣", "\u0301", "😀", "𝐀", "-", ".", "/", "\n", "\u00a0"];
// Long s, Kelvin sign, dotless i: fold into ASCII under Unicode rules or upper-casing, never under JavaScript's `i` without `u`.
const LIPAT: Record<string, string> = { s: "\u017f", k: "\u212a", i: "\u0131" };

export function kasusKebutuhan(rnd: () => number): Kasus[] {
  const pick = <T>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)] as T;
  const campur = (t: string) => [...t].map((c) => (rnd() < 0.5 ? c.toUpperCase() : c)).join("");
  /** `n` UTF-16 units of filler, which is how JavaScript counts a gap. */
  const isi = (n: number, huruf: string[]) => {
    let t = "";
    while (t.length < n) t += pick(huruf);
    return t.length > n ? `${t.slice(0, n - 1).replace(/[\ud800-\udbff]$/, "-")}-` : t;
  };
  const gabung = (f: Frasa, celah: (n: number) => string) =>
    f.bagian.reduce((t, b, j) => t + (j ? celah(f.celah[j - 1] ?? 0) : "") + b, "");
  const LATIN = ["a", "e", "n", " ", " ", "-", "2", "."];
  const ASING = ["é", "ü", "字", "م", " "];
  const EMOJI = ["😀", "𝐀", "🇮🇩"];
  const wajar = (f: Frasa) => gabung(f, (n) => ` ${isi(Math.floor(rnd() * (n - 2)), LATIN)} `.slice(0, n));

  const rows: Kasus[] = [];
  for (let i = -1; i <= KEBUTUHAN.length; i++) rows.push({ fn: "daftar", args: [i] });

  const semua = KEBUTUHAN.map((k) => frasa(k.kata.source));
  KEBUTUHAN.forEach((k, no) => {
    const cocok = (t: string) => rows.push({ fn: "cocok", args: [k.id, t] });
    const fs = semua[no] as Frasa[];
    cocok(k.nama);
    cocok(k.nama.toUpperCase());
    cocok(k.nama.toLowerCase().replace(/\s+/g, ""));
    cocok("");

    for (const f of fs) {
      cocok(wajar(f));
      cocok(`SK Bupati: ${campur(wajar(f))}, 2026`);
      // OCR text that lost its spaces.
      cocok(`lampiran${gabung(f, () => "").replace(/\s+/g, "")}daerah`);
    }

    const f = () => pick(fs);
    for (let j = 0; j < 4; j++) {
      const t = wajar(f());
      cocok(`${pick(TETANGGA)}${t}${pick(TETANGGA)}`);
      cocok(pick(TETANGGA) + t);
      cocok(t + pick(TETANGGA));
    }
    for (const [dari, ke] of Object.entries(LIPAT)) {
      const t = wajar(f());
      if (t.includes(dari)) cocok(t.replaceAll(dari, ke));
    }
    // A space that became a line break, tab or no-break space is not the pattern's literal space.
    cocok(wajar(f()).replace(" ", pick(["\n", "\t", "\u00a0", "  "])));

    const berongga = fs.filter((x) => x.celah.length);
    if (berongga.length) {
      for (const huruf of [LATIN, ASING, EMOJI]) {
        for (const d of [-1, 0, 1]) cocok(gabung(pick(berongga), (n) => isi(n + d, huruf)));
        // Between N UTF-16 units and N characters: the two ways of counting disagree here.
        cocok(gabung(pick(berongga), (n) => isi(Math.floor(n * 1.6), huruf)));
      }
      for (const p of PUTUS) cocok(gabung(pick(berongga), () => ` ${p} `));
    }

    // Other needs' names and phrases: mostly no match, and overlaps must overlap the same way.
    for (let j = 0; j < 3; j++) cocok(pick(KEBUTUHAN).nama);
    for (let j = 0; j < 3; j++) cocok(Array.from({ length: 6 }, () => wajar(pick(pick(semua)))).join(pick([" ", "\n", ". "])));
  });
  return rows;
}
