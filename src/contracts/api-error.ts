// Sementara sampai PORT-4 membangkitkan berkas ini dari rust/crates/pemdi-contracts.

/** The thirteen base rows of `.agents/error-codes.tsv`, with their status and default message. */
export const ERROR_CODES = {
  invalid_request: { status: 400, message: "The request is not valid." },
  unauthenticated: { status: 401, message: "Sign in or send a valid API key." },
  permission_denied: { status: 403, message: "You do not have permission to do this." },
  not_found: { status: 404, message: "Not found." },
  method_not_allowed: { status: 405, message: "This method is not allowed here." },
  conflict: { status: 409, message: "The request conflicts with the current state." },
  payload_too_large: { status: 413, message: "The request body is too large." },
  unsupported_media_type: { status: 415, message: "This content type is not supported." },
  rate_limited: { status: 429, message: "Too many requests. Try again later." },
  internal: { status: 500, message: "Something went wrong on our side." },
  upstream_failed: { status: 502, message: "A service we depend on returned an error." },
  unavailable: { status: 503, message: "The service is temporarily unavailable. Try again later." },
  timeout: { status: 504, message: "The request took too long." },
} as const;

export type ErrorCode = keyof typeof ERROR_CODES;

/** The error body of `docs/conventions.md`. */
export type ErrorBody = { error: { code: ErrorCode; message: string; requestId: string } };

/** The `error` line of an NDJSON stream. Routes today send a string; the convention sends the object. */
export type StreamError = { type: "error"; error: string | ErrorBody["error"] };

/** The lines a stream hands to its caller: `error` arrives as a rejected `ApiError` instead. */
export type StreamEvent<T extends { type: string }> = Exclude<T, StreamError>;
