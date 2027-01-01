/**
 * Format rekaman oracle ber-I/O (`tests/rekaman/<modul>/<nama>.json`, docs/port/README.md §2) dan
 * redaksinya. Redaksi dijalankan saat menulis; `masalahRedaksi` memeriksanya lagi saat menulis dan
 * saat membaca, sehingga berkas yang disunting tangan pun ditolak.
 */
export const DIHILANGKAN = "<dihilangkan>";

export type Header = Record<string, string | string[]>;
export type Pertukaran = {
  method: string;
  /** Path dan query, relatif terhadap alamat dasar upstream. */
  path: string;
  requestHeaders: Header;
  requestBody: string | null;
  status?: number;
  responseHeaders?: Header;
  responseBody?: string | null;
  /** responseBody melebihi 64 KiB dan dipotong; rekaman seperti ini tidak dapat diputar ulang. */
  dipotong?: true;
  /** Pengganti respons: permintaan tidak pernah dijawab. */
  galat?: "koneksi";
};
export type Rekaman = {
  nama: string;
  sumber: string;
  masuk: { fn: string; args: unknown[] };
  upstream: Pertukaran[];
  keluar: unknown;
};
/** Nama variabel lingkungan dan nilainya. */
export type Rahasia = [nama: string, nilai: string][];

const ENV_RAHASIA = ["LAKEHOUSE_EMAIL", "LAKEHOUSE_PASSWORD", "LAKEHOUSE_TENANT_ID", "LLM_KEY", "LLM_SESSION", "PEMDI_SESSION_SECRET"];
const HEADER_RAHASIA = new Set(["cookie", "authorization", "x-opencode-session", "x-tenant"]);
const KUNCI_RAHASIA = "email|password|passwd|sandi|secret|token|access_token|refresh_token|api_?key";
const KUNCI = new RegExp(`^(?:${KUNCI_RAHASIA})$`, "i");

// Setiap penggantian idempoten: hasil redaksi yang diredaksi lagi tidak berubah (dipakai pemeriksa).
const POLA: [RegExp, string][] = [
  [new RegExp(`("(?:${KUNCI_RAHASIA})"\\s*:\\s*)"(?:[^"\\\\]|\\\\.)*"`, "gi"), `$1"${DIHILANGKAN}"`],
  [/lh_session=[^;,\s"'\\]*/g, `lh_session=${DIHILANGKAN}`],
  [/(bearer\s+)[^\s"'\\]+/gi, `$1${DIHILANGKAN}`],
  [/eyJ[\w-]+(?:\.[\w-]*)*/g, DIHILANGKAN],
  [/oc_sk_[\w-]*/g, DIHILANGKAN],
];
/** Kunci rahasia dengan kutip ter-escape. Akhir nilainya tidak pasti di luar JSON, jadi sisa teks
 * dibuang; nilai yang sudah diredaksi dilewati (badan JSON yang dipotong sesudah redaksi). */
const POLA_ESCAPE = new RegExp(`(\\\\+"(?:${KUNCI_RAHASIA})\\\\+"\\s*:)(?!\\s*(?:\\\\+"${DIHILANGKAN}\\\\+"|${DIHILANGKAN}$))[\\s\\S]*`, "i");

export function rahasiaDari(env: Record<string, string | undefined>): Rahasia {
  return ENV_RAHASIA.flatMap((nama): Rahasia => {
    const nilai = env[nama];
    return nilai ? [[nama, nilai]] : [];
  });
}

/** Nilai yang sama sebagaimana tampil di dalam query dan di dalam string JSON, sampai enam kali bersarang. */
function bentuk(nilai: string): string[] {
  const hasil = new Set([encodeURIComponent(nilai), nilai]);
  let v = nilai;
  for (let i = 0; i < 6; i++) {
    v = JSON.stringify(v).slice(1, -1);
    hasil.add(v);
  }
  return [...hasil];
}

export function redaksiTeks(teks: string, rahasia: Rahasia): string {
  const nilai = rahasia.flatMap(([, v]) => bentuk(v)).sort((a, b) => b.length - a.length);
  const tanpaNilai = nilai.reduce((t, v) => t.replaceAll(v, DIHILANGKAN), teks);
  return POLA.reduce((t, [pola, ganti]) => t.replace(pola, ganti), redaksiJson(tanpaNilai, rahasia));
}

/** Rahasia di JSON yang tersimpan di dalam string JSON. Teks tanpa rahasia dikembalikan apa adanya. */
function redaksiJson(teks: string, rahasia: Rahasia): string {
  let isi: unknown;
  try {
    isi = JSON.parse(teks);
  } catch {
    return teks.replace(POLA_ESCAPE, `$1${DIHILANGKAN}`);
  }
  const bersih = JSON.stringify(redaksiNilai(isi, rahasia));
  // JSON.parse membuang kunci ganda tanpa tanda, jadi teks aslinya masih bisa memuat rahasia.
  return bersih === JSON.stringify(isi) && !POLA_ESCAPE.test(teks) ? teks : bersih;
}

/** Redaksi nilai JSON; sama dengan redaksi badan respons, supaya `keluar` cocok saat diputar ulang. */
export function redaksiNilai(v: unknown, rahasia: Rahasia): unknown {
  if (typeof v === "string") return redaksiTeks(v, rahasia);
  if (Array.isArray(v)) return v.map((x) => redaksiNilai(x, rahasia));
  if (v === null || typeof v !== "object") return v;
  return Object.fromEntries(
    Object.entries(v).map(([k, x]) => [redaksiTeks(k, rahasia), KUNCI.test(k) && typeof x === "string" ? DIHILANGKAN : redaksiNilai(x, rahasia)]),
  );
}

/** Nama cookie dan skema `Bearer` bukan rahasia dan harus tetap dapat dibandingkan. */
function redaksiHeaderRahasia(nama: string, nilai: string): string {
  if (nama === "cookie") return nilai.replace(/([^=;\s]+)=[^;]*/g, `$1=${DIHILANGKAN}`);
  if (nama === "authorization") return nilai.replace(/^(Bearer )?.*$/s, `$1${DIHILANGKAN}`);
  return DIHILANGKAN;
}

export function redaksiHeader(headers: Headers, rahasia: Rahasia): Header {
  const hasil: Header = {};
  headers.forEach((nilai, nama) => {
    if (nama !== "set-cookie") hasil[nama] = HEADER_RAHASIA.has(nama) ? redaksiHeaderRahasia(nama, nilai) : redaksiTeks(nilai, rahasia);
  });
  const cookie = headers.getSetCookie().map((c) => c.replace(/=[^;]*/, `=${DIHILANGKAN}`));
  if (cookie.length > 0) hasil["set-cookie"] = cookie;
  return hasil;
}

function headerBersih(nama: string, nilai: string | string[]): boolean {
  if (nama === "set-cookie") return [nilai].flat().every((c) => /^[^=;]+=<dihilangkan>(?:;|$)/.test(c));
  if (nama === "cookie") return [nilai].flat().every((c) => /^[^=;\s]+=<dihilangkan>(?:; [^=;\s]+=<dihilangkan>)*$/.test(c));
  if (nama === "authorization") return [nilai].flat().every((v) => /^(?:Bearer )?<dihilangkan>$/.test(v));
  return !HEADER_RAHASIA.has(nama) || nilai === DIHILANGKAN;
}

function* teksDi(v: unknown, jalur: string): Generator<[jalur: string, teks: string]> {
  if (v === null || v === undefined) return;
  if (typeof v !== "object") {
    yield [jalur, String(v)];
    return;
  }
  for (const [k, x] of Object.entries(v)) {
    // Kunci bisa berisi rahasia itu sendiri, jadi jalurnya tidak dicetak.
    if (!Array.isArray(v)) yield [`nama kunci di ${jalur}`, k];
    yield* teksDi(x, Array.isArray(v) || jalur === "rekaman" ? `${jalur}.${k}` : jalur);
  }
}

/** Rahasia yang masih terlihat. Pesannya menyebut tempat dan nama variabel, tidak pernah nilainya. */
export function masalahRedaksi(rekaman: Rekaman, rahasia: Rahasia): string[] {
  const masalah: string[] = [];
  rekaman.upstream.forEach((p, i) => {
    for (const [nama, nilai] of [...Object.entries(p.requestHeaders), ...Object.entries(p.responseHeaders ?? {})]) {
      const k = nama.toLowerCase();
      if (!headerBersih(k, nilai)) masalah.push(`header ${k} belum diredaksi di upstream.${i}`);
    }
  });
  for (const [jalur, teks] of teksDi(rekaman, "rekaman")) {
    for (const [nama, nilai] of rahasia) {
      if (bentuk(nilai).some((b) => teks.includes(b))) masalah.push(`nilai ${nama} muncul di ${jalur}`);
    }
    if (redaksiTeks(teks, []) !== teks) masalah.push(`pola rahasia di ${jalur}`);
  }
  return masalah;
}

/** Isi berkas. Menolak (melempar) bila masih ada rahasia. */
export function serialkan(rekaman: Rekaman, rahasia: Rahasia): string {
  const masalah = masalahRedaksi(rekaman, rahasia);
  if (masalah.length > 0) throw new Error(`menolak menulis: ${masalah.join("; ")}`);
  // Angka tak hingga bukan JSON; ditulis sebagai string seperti di run.ts (differences.md D-1).
  return `${JSON.stringify(rekaman, (_k, x) => (typeof x === "number" && !Number.isFinite(x) ? String(x) : x), 2)}\n`;
}

/** Membaca rekaman untuk diputar ulang. Menolak (melempar) bila belum diredaksi atau terpotong. */
export function bacaRekaman(isi: string, rahasia: Rahasia): Rekaman {
  const rekaman = JSON.parse(isi) as Rekaman;
  const masalah = masalahRedaksi(rekaman, rahasia);
  if (rekaman.upstream.some((p) => p.dipotong)) masalah.push("responseBody dipotong, tidak dapat diputar ulang");
  if (masalah.length > 0) throw new Error(`menolak membaca: ${masalah.join("; ")}`);
  return rekaman;
}
