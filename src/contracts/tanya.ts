// Sementara sampai PORT-4 membangkitkan berkas ini dari rust/crates/pemdi-contracts.

export type Row = Record<string, unknown>;

export type ChatMessage = { role: "user" | "assistant"; content: string };

/** One tool call the lakehouse copilot reports. */
export type ToolTrace = { tool: string; args: Record<string, unknown>; ok: boolean; result: unknown };

/** POST /api/ask */
export type PermintaanTanya = { messages: ChatMessage[] };

export type JawabanTanya = { type: "done"; answer: string; sql: string | null; columns: string[]; rows: Row[]; queries: number };

/** One NDJSON line of POST /api/ask. */
export type EventTanya =
  | { type: "ping" }
  | { type: "status"; phase: string }
  | { type: "tool"; tool: string }
  | { type: "delta"; text: string }
  | JawabanTanya
  | { type: "error"; error: string };

/** POST /api/ask/saran; a failure answers 200 with an empty list. */
export type PermintaanSaran = { question: string; answer: string };
export type Saran = { saran: string[] };
