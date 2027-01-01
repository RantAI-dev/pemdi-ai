/**
 * Satu tempat untuk memformat angka di layar (locale id-ID). Murni: tanpa React, tanpa I/O, dan
 * tanpa impor, karena `src/lib/utils.ts` dan `src/lib/*-tampil.ts` mengimpor berkas ini.
 */

/** Jumlah desimal yang dipakai aplikasi; masing-masing punya satu `Intl.NumberFormat`. */
export type Desimal = 0 | 1 | 2 | 3;

const tetap = (d: Desimal) => new Intl.NumberFormat("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d });
const maks = (d: Desimal) => new Intl.NumberFormat("id-ID", { maximumFractionDigits: d });
const TETAP = [tetap(0), tetap(1), tetap(2), tetap(3)] as const;
const MAKS = [maks(0), maks(1), maks(2), maks(3)] as const;

type Angka = number | null | undefined;
const hampa = (n: Angka): n is null | undefined => n == null || Number.isNaN(n);

/** Penanda nilai yang tidak ada: en dash (U+2013). */
export function kosong(): string {
  return "–";
}

/** Desimal seperlunya: 1234 → "1.234", 12.5 → "12,5". */
export function angka(n: Angka, maksDesimal: Desimal = 2): string {
  return hampa(n) ? kosong() : MAKS[maksDesimal].format(n);
}

/** Desimal tetap: 4.8 → "4,80". */
export function desimal(n: Angka, d: Desimal = 2): string {
  return hampa(n) ? kosong() : TETAP[d].format(n);
}

/** Angka 0–100: 96.59 → "96,59%"; tepat 100 → "100%" tanpa desimal. */
export function persen(n: Angka, d: Desimal = 2): string {
  return n === 100 ? "100%" : persenTetap(n, d);
}

/** Seperti `persen`, tetapi 100 tetap berdesimal: "100,00%" (Makro, PROSN, tren sumber). */
export function persenTetap(n: Angka, d: Desimal = 2): string {
  return hampa(n) ? kosong() : `${desimal(n, d)}%`;
}

/** Pecahan 0–1, dikalikan 100 lebih dulu: 0.9659 → "97%". */
export function persenPecahan(n: Angka, d: Desimal = 0): string {
  return hampa(n) ? kosong() : persenTetap(n * 100, d);
}

/** 4.8 → "+4,80", -4.8 → "−4,80" (U+2212), 0 → "±0,00". */
export function bertanda(n: number, d: Desimal = 2): string {
  return `${n > 0 ? "+" : n < 0 ? "−" : "±"}${desimal(Math.abs(n), d)}`;
}

/** Perubahan dalam persen: "+2,35%". */
export function laju(n: Angka, d: Desimal = 2): string {
  return hampa(n) ? kosong() : `${bertanda(n, d)}%`;
}

/** Selisih dalam poin: "−1,20 poin". */
export function poin(n: Angka, d: Desimal = 2): string {
  return hampa(n) ? kosong() : `${bertanda(n, d)} poin`;
}

/** 2500 → "2,4 MB". Pembulatan dan pemisahnya sengaja berbeda dari `ukuranByte`. */
export function ukuranKb(kb: number | null, d: Desimal = 1): string {
  if (kb == null) return kosong();
  return kb >= 1024 ? `${angka(kb / 1024, d)} MB` : `${kb} KB`;
}

/** 2048 → "2 KB", 1500000 → "1.4 MB". Sengaja berbeda dari `ukuranKb`: KB bulat, MB selalu 1 desimal. */
export function ukuranByte(b: number): string {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}

/** Label grafik: paling panjang `maks` karakter, termasuk elipsis. */
export function potong(s: string, maks: number): string {
  return s.length > maks ? `${s.slice(0, maks - 1)}…` : s;
}
