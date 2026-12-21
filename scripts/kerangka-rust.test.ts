import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { DATA_RS, render } from "./kerangka-rust";

// data.rs is generated from the TS tables; a change to either side without the other fails here.
test("the Rust Indeks Pemdi tables match src/data/pemdi.ts and permen-kriteria.json", () => {
  expect(readFileSync(DATA_RS, "utf8")).toBe(render());
});
