import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { KEBUTUHAN } from "../src/data/kebutuhan";
import { DATA_RS, KEBUTUHAN_RS, POHON, pohonRs, render, renderKebutuhan, renderPohon } from "./kerangka-rust";

// data.rs is generated from the TS tables; a change to either side without the other fails here.
test("the Rust Indeks Pemdi tables match src/data/pemdi.ts and permen-kriteria.json", () => {
  expect(readFileSync(DATA_RS, "utf8")).toBe(render());
});

test("the Rust catalogue of data needs matches src/data/kebutuhan.ts", () => {
  expect(readFileSync(KEBUTUHAN_RS, "utf8")).toBe(renderKebutuhan());
});

test.each(POHON.map((k) => [k.slug, k] as const))("the Rust tree of %s matches src/data/kerangka", (_slug, k) => {
  expect(readFileSync(pohonRs(k), "utf8")).toBe(renderPohon(k));
});

// kebutuhan.rs gives JavaScript's meaning only to the syntax the catalogue uses today.
test("a pattern that Rust would read differently is refused", () => {
  const satu = KEBUTUHAN.slice(0, 1);
  for (const kata of [/sop/, /sop/iu, /\w+/i, /\d/i, /a.b/i, /^sop/i, /(?=sop)/i, /[^a]/i, /é/i]) {
    expect(() => renderKebutuhan(satu.map((k) => ({ ...k, kata })))).toThrow("does not translate");
  }
});
