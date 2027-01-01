/**
 * Oracle rekaman: menjalankan fungsi lama yang memakai jaringan dan mencatat permintaan, respons,
 * serta hasilnya ke `tests/rekaman/<modul>/<nama>.json`, tanpa rahasia (docs/port/README.md §2).
 *
 *   bun scripts/oracle/rekam.ts <modul> <nama> --sintetis         jawaban karangan dari skenario-io.ts
 *   bun scripts/oracle/rekam.ts <modul> --sintetis                semua skenario modul itu
 *   bun scripts/oracle/rekam.ts <modul> <nama> --replay <berkas>  jawaban dari berkas rekaman
 *   bun scripts/oracle/rekam.ts <modul> <nama>                    jaringan sungguhan, kredensial dari env
 *
 * `--out <berkas>` mengganti tujuan. Satu proses merekam satu kasus, sebab `lakehouse.ts` menyimpan
 * sesi di state modul.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { galatKeluar, MODULES_IO } from "./modules-io";
import { bacaRekaman, type Pertukaran, type Rahasia, type Rekaman, rahasiaDari, redaksiHeader, redaksiNilai, redaksiTeks, serialkan } from "./rekaman";
import { ENV_UJI, type Jawaban, SKENARIO, SUMBER_SINTETIS } from "./skenario-io";

const BATAS_BADAN = 64 * 1024;
const BOUNDARY = "<batas>";

function gagal(pesan: string): never {
  console.error(`rekam: ${pesan}`);
  process.exit(2);
}

/** Boundary multipart acak di tiap permintaan, jadi diganti penanda tetap di header dan badan. */
async function catatPermintaan(req: Request, dasar: string, rahasia: Rahasia): Promise<Pertukaran> {
  if (!req.url.startsWith(`${dasar}/`)) throw new Error("permintaan ke alamat selain upstream modul ini");
  const headers = new Headers(req.headers);
  let badan = new TextDecoder("utf-8", { fatal: true }).decode(await req.arrayBuffer());
  const boundary = /^multipart\/form-data; *boundary=(.+)$/.exec(headers.get("content-type") ?? "")?.[1];
  if (boundary) {
    badan = badan.replaceAll(boundary, BOUNDARY);
    headers.set("content-type", `multipart/form-data; boundary=${BOUNDARY}`);
  }
  return {
    method: req.method,
    path: req.url.slice(dasar.length),
    requestHeaders: redaksiHeader(headers, rahasia),
    requestBody: badan ? redaksiTeks(badan, rahasia) : null,
  };
}

async function catatRespons(res: Response, rahasia: Rahasia): Promise<Partial<Pertukaran>> {
  // Hanya header yang dibaca klien lama; sisanya (date, id permintaan) berubah tiap kali.
  const headers = new Headers(res.headers);
  for (const nama of [...headers.keys()]) if (nama !== "content-type" && nama !== "set-cookie") headers.delete(nama);
  // Redaksi dulu, baru potong: rahasia yang terbelah tidak dikenali lagi.
  const badan = Buffer.from(redaksiTeks(await res.text(), rahasia));
  const dipotong = badan.length > BATAS_BADAN;
  // `stream` membuang karakter yang terbelah di ujung potongan.
  const isi = dipotong ? new TextDecoder().decode(badan.subarray(0, BATAS_BADAN), { stream: true }) : badan.toString();
  return { status: res.status, responseHeaders: redaksiHeader(headers, rahasia), responseBody: isi || null, ...(dipotong ? { dipotong } : {}) };
}

function respons(j: Jawaban): Response {
  if ("galat" in j) throw new TypeError("koneksi ditolak (tiruan)");
  const headers = new Headers();
  for (const [nama, nilai] of Object.entries(j.responseHeaders ?? {})) {
    for (const v of [nilai].flat()) headers.append(nama, v);
  }
  return new Response(j.responseBody ?? null, { status: j.status, headers });
}

type Tugas = Pick<Rekaman, "nama" | "sumber" | "masuk"> & { modul: string; /** null: jaringan sungguhan */ jawaban: Jawaban[] | null };

async function rekam({ modul, nama, sumber, masuk, jawaban }: Tugas, rahasia: Rahasia): Promise<Rekaman> {
  const io = MODULES_IO[modul];
  const dasar = new URL(io.dasar()).href.replace(/\/$/, "");
  const panggil = (await io.muat())[masuk.fn];
  if (!panggil) throw new Error(`${modul} tidak punya fungsi "${masuk.fn}"`);

  const upstream: Pertukaran[] = [];
  // Klien lama menangkap setiap galat fetch dan melaporkannya sebagai 503, jadi kesalahan perekam
  // sendiri disimpan di sini dan diperiksa sesudahnya.
  const kesalahan: unknown[] = [];
  const fetchAsli = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const jawab = jawaban?.[upstream.length];
    let p: Pertukaran;
    try {
      if (jawaban && !jawab) throw new Error(`jawaban habis pada permintaan ke-${upstream.length + 1}`);
      p = await catatPermintaan(new Request(input, init), dasar, rahasia);
    } catch (e) {
      kesalahan.push(e);
      throw e;
    }
    upstream.push(p);
    let res: Response;
    try {
      res = jawab ? respons(jawab) : await fetchAsli(input, init);
    } catch (e) {
      p.galat = "koneksi";
      throw e;
    }
    Object.assign(p, await catatRespons(res.clone(), rahasia));
    return res;
  }) as typeof fetch;

  let keluar: unknown;
  try {
    keluar = (await panggil(masuk.args)) ?? null; // undefined (204) ditulis null
  } catch (e) {
    if (!(e instanceof Error)) throw e;
    keluar = galatKeluar(e);
  } finally {
    globalThis.fetch = fetchAsli;
  }
  if (kesalahan.length > 0) throw kesalahan[0];
  if (upstream.length === 0) throw new Error("tidak ada permintaan yang dikirim");
  if (jawaban && jawaban.length > upstream.length) throw new Error(`${jawaban.length - upstream.length} jawaban tidak terpakai`);
  return { nama, sumber, masuk, upstream, keluar: redaksiNilai(keluar, rahasia) };
}

/** Kredensial palsu menggantikan env, jadi .env.local yang dimuat Bun tidak pernah dipakai. */
function pakaiEnvUji(tanpa: string[], model?: string): void {
  for (const [nama, nilai] of Object.entries(ENV_UJI)) {
    if (tanpa.includes(nama)) delete process.env[nama];
    else process.env[nama] = nilai;
  }
  if (model) process.env.LLM_MODEL = model;
}

/** Env opsional tidak tercatat di rekaman, tetapi terlihat dari permintaan yang dihasilkannya. */
function pakaiEnvRekaman(r: Rekaman): void {
  const tanpa = Object.entries({ "x-tenant": "LAKEHOUSE_TENANT_ID", "x-opencode-session": "LLM_SESSION" })
    .filter(([header]) => !r.upstream.some((p) => header in p.requestHeaders))
    .map(([, env]) => env);
  pakaiEnvUji(tanpa, /"model":"([^"]+)"/.exec(r.upstream[0]?.requestBody ?? "")?.[1]);
}

const { values: opsi, positionals } = parseArgs({
  allowPositionals: true,
  options: { replay: { type: "string" }, sintetis: { type: "boolean" }, out: { type: "string" } },
});
const [modul = "", nama] = positionals;
const skenario = SKENARIO[modul];
if (!skenario) gagal(`modul tidak dikenal "${modul}". Ada: ${Object.keys(SKENARIO).join(", ")}`);
if (opsi.sintetis && opsi.replay) gagal("pilih salah satu: --sintetis atau --replay");

if (!nama) {
  if (!opsi.sintetis || opsi.out) gagal("sebut nama kasus, atau pakai --sintetis tanpa --out untuk semua");
  for (const n of Object.keys(skenario)) {
    const { exitCode } = Bun.spawnSync([process.execPath, import.meta.path, modul, n, "--sintetis"], { stdio: ["ignore", "inherit", "inherit"] });
    if (exitCode !== 0) process.exit(exitCode);
  }
  process.exit(0);
}

try {
  const s = skenario[nama];
  const rahasiaAsli = rahasiaDari(process.env);
  let tugas: Tugas;
  if (opsi.replay) {
    const r = bacaRekaman(readFileSync(opsi.replay, "utf8"), rahasiaAsli);
    const jawaban = r.upstream.map((p): Jawaban => (p.galat ? { galat: p.galat } : { status: p.status ?? 0, responseHeaders: p.responseHeaders, responseBody: p.responseBody }));
    tugas = { modul, nama, sumber: r.sumber, masuk: r.masuk, jawaban };
    pakaiEnvRekaman(r);
  } else if (!s) {
    gagal(`tidak ada skenario "${nama}" di skenario-io.ts`);
  } else if (opsi.sintetis) {
    tugas = { modul, nama, sumber: SUMBER_SINTETIS, masuk: s.masuk, jawaban: s.jawaban };
    pakaiEnvUji(s.tanpa ?? []);
  } else {
    tugas = { modul, nama, sumber: `lokal ${new Date().toISOString().slice(0, 10)}`, masuk: s.masuk, jawaban: null };
  }
  const rahasia = [...rahasiaAsli, ...rahasiaDari(process.env)];
  const isi = serialkan(await rekam(tugas, rahasia), rahasia);
  const tujuan = opsi.out ?? join(import.meta.dir, "../../tests/rekaman", modul, `${nama}.json`);
  mkdirSync(dirname(tujuan), { recursive: true });
  writeFileSync(tujuan, isi);
  console.log(`rekam: ${tujuan}`);
} catch (e) {
  gagal(e instanceof Error ? e.message : String(e));
}
