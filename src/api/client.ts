// The only file in the UI that calls `fetch`.
import { ERROR_CODES, type ErrorBody, type ErrorCode, type StreamEvent } from "@/contracts/api-error";

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** `fetchImpl` lets a test answer requests without patching `globalThis`. */
export type ApiInit = RequestInit & { fetchImpl?: Fetch };

export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly requestId: string;
  /** Raw text of a route that still answers `{error: "…"}`; never the `message` for a status ≥ 500. */
  readonly legacyMessage?: string;

  constructor(code: ErrorCode, status: number, requestId: string, message: string, legacyMessage?: string) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.requestId = requestId;
    this.legacyMessage = legacyMessage;
  }
}

function codeFor(status: number): ErrorCode {
  if (status >= 400 && status <= 499) return "invalid_request";
  if (status === 502) return "upstream_failed";
  if (status === 503) return "unavailable";
  if (status === 504) return "timeout";
  return "internal";
}

function isErrorObject(x: unknown): x is ErrorBody["error"] {
  if (typeof x !== "object" || x === null) return false;
  const { code, message } = x as Record<string, unknown>;
  return typeof code === "string" && code in ERROR_CODES && typeof message === "string";
}

/** Error from a body of either shape; an empty or non-JSON body is read like `{error: undefined}`. */
function errorFrom(status: number, requestId: string, error: unknown): ApiError {
  if (isErrorObject(error)) return new ApiError(error.code, status, error.requestId || requestId, error.message);
  const code = codeFor(status);
  const legacy = typeof error === "string" && error ? error : undefined;
  return new ApiError(code, status, requestId, status < 500 && legacy ? legacy : ERROR_CODES[code].message, legacy);
}

function errorField(body: unknown): unknown {
  return typeof body === "object" && body !== null ? (body as Record<string, unknown>).error : undefined;
}

async function send(path: string, init: ApiInit = {}): Promise<{ res: Response; requestId: string }> {
  const { fetchImpl, ...rest } = init;
  const sent = crypto.randomUUID();
  const headers = new Headers(rest.headers);
  headers.set("x-request-id", sent);
  const req = { ...rest, headers };
  const res = await (fetchImpl ? fetchImpl(path, req) : fetch(path, req));
  const requestId = res.headers.get("x-request-id") ?? sent;
  if (!res.ok) throw errorFrom(res.status, requestId, errorField(await res.json().catch(() => null)));
  return { res, requestId };
}

async function read<T>(res: Response): Promise<T> {
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

/** A `FormData` body goes as multipart; anything else as JSON. */
function withBody(body: unknown, init: ApiInit = {}): ApiInit {
  const headers = new Headers(init.headers);
  if (body instanceof FormData) return { ...init, method: "POST", headers, body };
  headers.set("content-type", "application/json");
  return { ...init, method: "POST", headers, body: JSON.stringify(body) };
}

export async function apiGet<T>(path: string, init?: ApiInit): Promise<T> {
  return read<T>((await send(path, init)).res);
}

export async function apiPost<T>(path: string, body: unknown, init?: ApiInit): Promise<T> {
  return read<T>((await send(path, withBody(body, init))).res);
}

/**
 * POST and read an NDJSON answer line by line. An `error` line rejects with its `ApiError`; a broken
 * line, or a stream that closes before `done` or `error`, rejects with `upstream_failed`.
 */
export async function apiStream<T extends { type: string }>(path: string, body: unknown, onEvent: (e: StreamEvent<T>) => void, init?: ApiInit): Promise<void> {
  const req = withBody(body, init);
  const headers = new Headers(req.headers);
  headers.set("accept", "application/x-ndjson");
  const { res, requestId } = await send(path, { ...req, headers });
  const broken = () => new ApiError("upstream_failed", res.status, requestId, ERROR_CODES.upstream_failed.message);
  if (!res.body) throw broken();

  let selesai = false;
  const line = (text: string) => {
    const t = text.trim();
    if (!t) return;
    let ev: unknown;
    try {
      ev = JSON.parse(t);
    } catch {
      throw broken();
    }
    if (typeof ev !== "object" || ev === null || typeof (ev as { type?: unknown }).type !== "string") throw broken();
    const { type, error } = ev as { type: string; error?: unknown };
    if (type === "error") {
      if (isErrorObject(error)) throw new ApiError(error.code, res.status, error.requestId || requestId, error.message);
      const teks = typeof error === "string" && error ? error : undefined;
      throw new ApiError("upstream_failed", res.status, requestId, teks ?? ERROR_CODES.upstream_failed.message, teks);
    }
    if (type === "done") selesai = true;
    onEvent(ev as StreamEvent<T>);
  };

  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    buf += done ? dec.decode() : dec.decode(value, { stream: true });
    let nl = buf.indexOf("\n");
    while (nl >= 0) {
      line(buf.slice(0, nl));
      buf = buf.slice(nl + 1);
      nl = buf.indexOf("\n");
    }
    if (done) break;
  }
  line(buf);
  if (!selesai) throw broken();
}
