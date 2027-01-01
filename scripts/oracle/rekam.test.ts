import { afterAll, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { query } from "../../src/lib/lakehouse";
import { bacaRekaman, type Rekaman, redaksiTeks, serialkan } from "./rekaman";
import { SKENARIO } from "./skenario-io";

const DIR = join(import.meta.dir, "../../tests/rekaman");
const tmp = mkdtempSync(join(tmpdir(), "rekam-"));
afterAll(() => rmSync(tmp, { recursive: true }));

const isi = (modul: string, nama: string) => readFileSync(join(DIR, modul, `${nama}.json`), "utf8");

/** cwd di luar repo dan env kosong: .env.local pengembang tidak ikut dimuat Bun. */
async function jalan(args: string[], env: Record<string, string> = {}) {
  const p = Bun.spawn([process.execPath, join(import.meta.dir, "rekam.ts"), ...args], { cwd: tmp, env, stdout: "pipe", stderr: "pipe" });
  const stderr = await new Response(p.stderr).text();
  return { kode: await p.exited, stderr };
}

for (const [modul, skenario] of Object.entries(SKENARIO)) {
  test(`${modul}: rekaman sama persis bila direkam ulang, dari skenario maupun dari berkasnya`, async () => {
    const nama = Object.keys(skenario);
    expect(readdirSync(join(DIR, modul)).sort()).toEqual(nama.map((n) => `${n}.json`).sort());
    for (const n of nama) {
      const a = join(tmp, `${modul}-${n}-a.json`);
      const b = join(tmp, `${modul}-${n}-b.json`);
      const [s, r] = await Promise.all([
        jalan([modul, n, "--sintetis", "--out", a]),
        jalan([modul, n, "--replay", join(DIR, modul, `${n}.json`), "--out", b]),
      ]);
      expect([n, s.stderr, r.stderr]).toEqual([n, "", ""]);
      expect(readFileSync(a, "utf8")).toBe(isi(modul, n));
      expect(readFileSync(b, "utf8")).toBe(isi(modul, n));
    }
  }, 60_000);
}

test("menolak menulis bila nilai rahasia muncul di masukan; pesannya tidak memuat nilainya", async () => {
  for (const env of ["LAKEHOUSE_PASSWORD", "LLM_KEY", "LLM_SESSION", "PEMDI_SESSION_SECRET"]) {
    const out = join(tmp, `tolak-${env}.json`);
    // Nilai palsu ini memang ada di SQL skenario query-ok.
    const { kode, stderr } = await jalan(["lakehouse", "query-ok", "--sintetis", "--out", out], { [env]: "contoh_kecamatan" });
    expect(kode).toBe(2);
    expect(stderr).toContain(`menolak menulis: nilai ${env} muncul di`);
    expect(stderr).not.toContain("contoh_kecamatan");
    expect(existsSync(out)).toBe(false);
  }
});

test("serialkan menolak rahasia yang ter-escape, pola token, dan header mentah", () => {
  const dasar = bacaRekaman(isi("lakehouse", "query-ok"), []);
  const dengan = (ubah: Partial<Rekaman>): Rekaman => ({ ...dasar, ...ubah });
  const jwt = `ey${"JhbGciOi"}.palsu.palsu`;
  expect(() => serialkan(dengan({ keluar: { a: 'x\\"y' } }), [["LLM_KEY", 'x"y']])).toThrow("nilai LLM_KEY");
  expect(() => serialkan(dengan({ keluar: { [jwt]: 1 } }), [])).toThrow("pola rahasia di nama kunci");
  expect(() => serialkan(dengan({ masuk: { fn: "query", args: ["lh_session=palsu"] } }), [])).toThrow("pola rahasia di rekaman.masuk");
  // Bersarang: di badan JSON, dan di teks yang bukan JSON utuh (mis. baris log).
  const dalam = JSON.stringify({ log: JSON.stringify({ password: "palsu" }) });
  for (const teks of [dalam, `log: ${dalam}`]) {
    expect(() => serialkan(dengan({ masuk: { fn: "query", args: [teks] } }), [])).toThrow("pola rahasia di rekaman.masuk");
  }
});

test("redaksi teks log tidak menyisakan ekor rahasia yang memuat tanda kutip", () => {
  for (const sandi of ['awal",ekor', 'awal"}ekor', 'awal\\",ekor\\']) {
    const log = `log: ${JSON.stringify({ isi: JSON.stringify({ password: sandi, n: 1 }) })} selesai`;
    const hasil = redaksiTeks(log, []);
    expect(hasil).not.toMatch(/awal|ekor/);
    expect(redaksiTeks(hasil, [])).toBe(hasil);
  }
  // Yang pertama sudah diredaksi, yang kedua belum.
  expect(redaksiTeks('log \\"token\\":\\"<dihilangkan>\\",\\"password\\": \\"ekor\\"', [])).not.toContain("ekor");
});

test("redaksi menemukan rahasia di setiap susunan JSON bersarang", () => {
  const dalam = JSON.stringify({ password: "ekor" });
  const susunan: Record<string, string> = {
    "string JSON di tingkat atas": JSON.stringify(dalam),
    "di dalam nama kunci": JSON.stringify({ [dalam]: 1 }),
    "kunci ganda, yang pertama hilang saat diurai": `{"a":${JSON.stringify(dalam)},"a":1}`,
    "kunci ganda di tingkat kedua": JSON.stringify({ b: `{"a":${JSON.stringify(dalam)},"a":1}` }),
  };
  // Setiap bungkus diterapkan sampai empat tingkat, dalam semua urutan.
  const bungkus: ((t: string) => string)[] = [
    (t) => JSON.stringify(t),
    (t) => JSON.stringify({ isi: t }),
    (t) => JSON.stringify([1, t]),
    (t) => JSON.stringify({ [t]: null }),
    (t) => `{"a":${JSON.stringify(t)},"a":0}`,
    (t) => `log: ${t} selesai`,
  ];
  let tingkat = [dalam];
  for (let n = 1; n <= 4; n++) {
    tingkat = tingkat.flatMap((t) => bungkus.map((b) => b(t)));
    tingkat.forEach((t, i) => { susunan[`${n}.${i}`] = t; });
  }
  const bocor = Object.entries(susunan).filter(([, t]) => redaksiTeks(t, []).includes("ekor"));
  expect(bocor.slice(0, 5)).toEqual([]);
  // Nilai env rahasia yang ter-escape berkali-kali di teks log, di bawah kunci yang tidak dikenal.
  let log = 'x "ekor"\n';
  for (let n = 1; n <= 5; n++) {
    log = JSON.stringify({ catatan: log });
    expect(redaksiTeks(`log: ${log} selesai`, [["LLM_KEY", '"ekor"\n']])).not.toContain("ekor");
  }
  const berubah = Object.entries(susunan).filter(([, t]) => redaksiTeks(redaksiTeks(t, []), []) !== redaksiTeks(t, []));
  expect(berubah.slice(0, 5)).toEqual([]);
});

test("menolak membaca rekaman yang belum diredaksi atau terpotong", async () => {
  const ubah = (f: (r: Rekaman) => void): string => {
    const r = JSON.parse(isi("lakehouse", "query-ok")) as Rekaman;
    f(r);
    return JSON.stringify(r);
  };
  const kasus: [string, string][] = [
    [ubah((r) => { r.upstream[1].requestHeaders.cookie = "lh_session=palsu"; }), "header cookie"],
    [ubah((r) => { r.upstream[1].requestHeaders["X-Tenant"] = "penyewa"; }), "header x-tenant"],
    [ubah((r) => { r.upstream[0].responseHeaders = { "set-cookie": ["lain=nilai; Path=/"] }; }), "header set-cookie"],
    [ubah((r) => { r.upstream[0].requestBody = '{"email":"a@contoh.invalid","password":"palsu"}'; }), "pola rahasia di rekaman.upstream.0"],
    [ubah((r) => { r.upstream[1].dipotong = true; }), "dipotong"],
  ];
  for (const [teks, pesan] of kasus) expect(() => bacaRekaman(teks, [])).toThrow(pesan);

  const berkas = join(tmp, "mentah.json");
  const out = join(tmp, "mentah-out.json");
  writeFileSync(berkas, kasus[0][0]);
  const { kode, stderr } = await jalan(["lakehouse", "query-ok", "--replay", berkas, "--out", out]);
  expect([kode, existsSync(out)]).toEqual([2, false]);
  expect(stderr).toContain("menolak membaca");
});

test("rekaman dari jaringan (stub 127.0.0.1) diredaksi, dan badan di atas 64 KiB dipotong", async () => {
  const sandi = 'sandi"palsu/stub';
  // JSON di dalam string JSON, dua tingkat.
  const bersarang = JSON.stringify({ log: JSON.stringify({ password: 'dalam"sekali\\', n: 1 }), api_key: "kunci-dalam" });
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: async (req) => {
      if (new URL(req.url).pathname === "/api/auth/login") {
        const headers = new Headers({ "x-permintaan": "acak" });
        headers.append("set-cookie", "lain=rahasia-lain; Path=/");
        headers.append("set-cookie", "lh_session=sesi-stub; HttpOnly");
        return new Response(JSON.stringify({ gema: await req.json() }), { headers });
      }
      return Response.json({ columns: [], rows: [{ token: "token-stub", catatan: `kunci ${sandi}`, penyewa: `milik ${req.headers.get("x-tenant")}`, bersarang, isi: "é".repeat(40_000) }], rowCount: 1, truncated: false });
    },
  });
  try {
    const out = join(tmp, "stub.json");
    const env = { LAKEHOUSE_URL: `http://127.0.0.1:${server.port}/`, LAKEHOUSE_EMAIL: "stub@contoh.invalid", LAKEHOUSE_PASSWORD: sandi, LAKEHOUSE_TENANT_ID: "penyewa-stub" };
    expect(await jalan(["lakehouse", "query-ok", "--out", out], env)).toEqual({ kode: 0, stderr: "" });
    const teks = readFileSync(out, "utf8");
    for (const bocor of ["stub@", "palsu/stub", "sesi-stub", "token-stub", "rahasia-lain", "acak", "penyewa-stub", "dalam", "sekali"]) expect(teks).not.toContain(bocor);
    const r = JSON.parse(teks) as Rekaman;
    expect(r.sumber).toStartWith("lokal ");
    expect(r.upstream.map((p) => p.path)).toEqual(["/api/auth/login", "/api/query/run"]);
    expect(r.upstream[1].dipotong).toBe(true);
    expect(Buffer.byteLength(r.upstream[1].responseBody ?? "")).toBeLessThanOrEqual(64 * 1024);
  } finally {
    await server.stop(true);
  }
});

test("keluar sama dengan hasil fungsi lama yang dipanggil tanpa perekam", async () => {
  const fetchAsli = globalThis.fetch;
  const envAsli = { ...process.env };
  process.env.LAKEHOUSE_EMAIL = "uji@contoh.invalid";
  process.env.LAKEHOUSE_PASSWORD = "sandi-palsu-uji";
  const pakai = (r: Rekaman) => {
    globalThis.fetch = (async (url: string) => {
      const p = r.upstream[url.endsWith("/api/auth/login") ? 0 : 1];
      const headers = new Headers({ "content-type": "application/json" });
      if (p === r.upstream[0]) headers.append("set-cookie", "lh_session=palsu");
      return new Response(p.responseBody, { status: p.status, headers });
    }) as unknown as typeof fetch;
  };
  try {
    const ok = bacaRekaman(isi("lakehouse", "query-ok"), []);
    pakai(ok);
    expect(await query(String(ok.masuk.args[0]))).toEqual(ok.keluar as Awaited<ReturnType<typeof query>>);

    // `keluar` tidak memuat pesan, jadi potongan 300 karakter hanya terbukti di sini.
    const galat = bacaRekaman(isi("lakehouse", "galat-500-teks"), []);
    pakai(galat);
    const e = await query("SELECT 1").catch((x: unknown) => x);
    expect(e).toMatchObject({ status: 500, message: galat.upstream[1].responseBody?.slice(0, 300) });
  } finally {
    globalThis.fetch = fetchAsli;
    for (const k of ["LAKEHOUSE_EMAIL", "LAKEHOUSE_PASSWORD"]) {
      if (envAsli[k] === undefined) delete process.env[k];
      else process.env[k] = envAsli[k];
    }
  }
});
