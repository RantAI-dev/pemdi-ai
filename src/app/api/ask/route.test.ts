import { afterEach, describe, expect, mock, test } from "bun:test";

// The copilot can take minutes before its first byte; Cloudflare cuts a response silent for 100 s.
let upstream: () => Promise<Response> = () => new Promise(() => {});
const lakehouse = await import("@/lib/lakehouse");
mock.module("@/lib/lakehouse", () => ({ ...lakehouse, lhFetch: () => upstream() }));
mock.module("@/lib/user-tables", () => ({ userTables: async () => [] }));
mock.module("@/lib/tables", () => ({ schemaContext: () => "" }));

const { POST } = await import("./route");

const tanya = () =>
  POST(new Request("http://x/api/ask", { method: "POST", body: JSON.stringify({ messages: [{ role: "user", content: "Berapa penduduk?" }] }) }));

async function baris(res: Response, n: number): Promise<{ type: string; error?: string }[]> {
  const reader = res.body?.getReader();
  if (!reader) throw new Error("tanpa body");
  const dec = new TextDecoder();
  let buf = "";
  while (buf.split("\n").filter(Boolean).length < n) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
  }
  void reader.cancel();
  return buf.split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

const dalam = <T>(ms: number, p: Promise<T>) =>
  Promise.race([p, new Promise<never>((_, tolak) => setTimeout(() => tolak(new Error(`lebih dari ${ms} ms`)), ms))]);

afterEach(() => {
  upstream = () => new Promise(() => {});
});

describe("POST /api/ask", () => {
  test("answers at once with a ping while the copilot has not replied yet", async () => {
    const res = await dalam(500, tanya());
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/x-ndjson");
    expect(await dalam(500, baris(res, 1))).toEqual([{ type: "ping" }]);
  });

  test("a failed copilot call becomes an error line in the stream", async () => {
    upstream = async () => Response.json({ error: "Authentication failed" }, { status: 401 });
    const res = await dalam(500, tanya());
    expect(res.status).toBe(200);
    expect(await dalam(500, baris(res, 2))).toEqual([{ type: "ping" }, { type: "error", error: "Authentication failed" }]);
  });

  test("an empty question is still a 400", async () => {
    const res = await POST(new Request("http://x/api/ask", { method: "POST", body: JSON.stringify({ messages: [] }) }));
    expect(res.status).toBe(400);
  });
});
