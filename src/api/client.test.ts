import { describe, expect, test } from "bun:test";
import { ApiError, apiGet, apiPost, apiStream } from "./client";

type Ev = { type: "delta"; text: string } | { type: "done"; answer: string } | { type: "error"; error: string };

/** A fetch that records the request and answers with `res`. */
function palsu(res: () => Response) {
  const terkirim: { url: string; init?: RequestInit }[] = [];
  const fetchImpl = async (url: string, init?: RequestInit) => {
    terkirim.push({ url, init });
    return res();
  };
  return { fetchImpl, terkirim };
}

/** An NDJSON body delivered in the given chunks, cut wherever the test says. */
function aliran(potongan: string[]) {
  const enc = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(c) {
      for (const p of potongan) c.enqueue(enc.encode(p));
      c.close();
    },
  });
}

async function tolak(p: Promise<unknown>): Promise<ApiError> {
  const e = await p.then(
    () => null,
    (x: unknown) => x,
  );
  if (!(e instanceof ApiError)) throw new Error(`expected ApiError, got ${String(e)}`);
  return e;
}

describe("apiGet / apiPost", () => {
  test("1: 200 returns the JSON and sends X-Request-Id", async () => {
    const { fetchImpl, terkirim } = palsu(() => Response.json({ a: 1 }));
    expect(await apiGet<{ a: number }>("/api/x", { fetchImpl })).toEqual({ a: 1 });
    expect(new Headers(terkirim[0]?.init?.headers).get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
  });

  test("2: 400 with the conventional body", async () => {
    const { fetchImpl } = palsu(() => Response.json({ error: { code: "invalid_request", message: "Bad.", requestId: "r1" } }, { status: 400 }));
    const e = await tolak(apiPost("/api/x", { b: 2 }, { fetchImpl }));
    expect(e.code).toBe("invalid_request");
    expect(e.requestId).toBe("r1");
    expect(e.status).toBe(400);
  });

  test("3: 500 without a body is internal with the registry message", async () => {
    const { fetchImpl } = palsu(() => new Response(null, { status: 500, headers: { "x-request-id": "srv-1" } }));
    const e = await tolak(apiGet("/api/x", { fetchImpl }));
    expect(e.code).toBe("internal");
    expect(e.message).toBe("Something went wrong on our side.");
    expect(e.requestId).toBe("srv-1");
  });

  test("5: 400 with a legacy string body keeps the text", async () => {
    const { fetchImpl } = palsu(() => Response.json({ error: "Pesan lama" }, { status: 400 }));
    const e = await tolak(apiGet("/api/x", { fetchImpl }));
    expect(e.code).toBe("invalid_request");
    expect(e.legacyMessage).toBe("Pesan lama");
    expect(e.message).toBe("Pesan lama");
  });

  test("legacy text of a 503 is kept aside, not shown", async () => {
    const { fetchImpl } = palsu(() => Response.json({ error: "connect ECONNREFUSED 10.0.0.1" }, { status: 503 }));
    const e = await tolak(apiGet("/api/x", { fetchImpl }));
    expect(e.code).toBe("unavailable");
    expect(e.message).not.toContain("ECONNREFUSED");
    expect(e.legacyMessage).toBe("connect ECONNREFUSED 10.0.0.1");
  });

  test("204 resolves to undefined", async () => {
    const { fetchImpl } = palsu(() => new Response(null, { status: 204 }));
    expect(await apiPost("/api/x", {}, { fetchImpl })).toBeUndefined();
  });

  test("apiPost sends JSON, FormData as multipart", async () => {
    const { fetchImpl, terkirim } = palsu(() => Response.json({}));
    await apiPost("/api/x", { b: 2 }, { fetchImpl });
    const form = new FormData();
    await apiPost("/api/y", form, { fetchImpl });
    expect(terkirim[0]?.init?.body).toBe('{"b":2}');
    expect(new Headers(terkirim[0]?.init?.headers).get("content-type")).toBe("application/json");
    expect(terkirim[1]?.init?.body).toBe(form);
    expect(new Headers(terkirim[1]?.init?.headers).get("content-type")).toBeNull();
  });
});

describe("apiStream", () => {
  test("4: a stream cut inside the done line delivers the delta and rejects upstream_failed", async () => {
    const { fetchImpl, terkirim } = palsu(() => new Response(aliran(['{"type":"delta","text":"Ha"}\n{"type":"done","ans'])));
    const diterima: Ev[] = [];
    const e = await tolak(apiStream<Ev>("/api/ask", {}, (ev) => diterima.push(ev), { fetchImpl }));
    expect(e.code).toBe("upstream_failed");
    expect(diterima).toEqual([{ type: "delta", text: "Ha" }]);
    expect(new Headers(terkirim[0]?.init?.headers).get("accept")).toBe("application/x-ndjson");
  });

  test("6: a broken line in the middle rejects upstream_failed, not SyntaxError", async () => {
    const { fetchImpl } = palsu(() => new Response(aliran(['{"type":"delta","text":"a"}\n{"ty', 'pe":del}\n{"type":"done","answer":"x"}\n'])));
    const e = await tolak(apiStream<Ev>("/api/ask", {}, () => undefined, { fetchImpl }));
    expect(e.code).toBe("upstream_failed");
  });

  test("lines split across chunks, blank lines and a last line without newline", async () => {
    const { fetchImpl } = palsu(() => new Response(aliran(['{"type":"del', 'ta","text":"a"}\n\n', '{"type":"done","answer":"x"}'])));
    const diterima: Ev[] = [];
    await apiStream<Ev>("/api/ask", {}, (ev) => diterima.push(ev), { fetchImpl });
    expect(diterima).toEqual([
      { type: "delta", text: "a" },
      { type: "done", answer: "x" },
    ]);
  });

  test("an error line becomes an ApiError with its code", async () => {
    const { fetchImpl } = palsu(() => new Response(aliran(['{"type":"error","error":{"code":"timeout","message":"Slow.","requestId":"r9"}}\n'])));
    const e = await tolak(apiStream<Ev>("/api/ask", {}, () => undefined, { fetchImpl }));
    expect(e.code).toBe("timeout");
    expect(e.requestId).toBe("r9");
  });

  test("a legacy error line keeps its text", async () => {
    const { fetchImpl } = palsu(() => new Response(aliran(['{"type":"error","error":"Kopilot gagal menjawab."}\n'])));
    const e = await tolak(apiStream<Ev>("/api/ask", {}, () => undefined, { fetchImpl }));
    expect(e.code).toBe("upstream_failed");
    expect(e.message).toBe("Kopilot gagal menjawab.");
    expect(e.legacyMessage).toBe("Kopilot gagal menjawab.");
  });
});
