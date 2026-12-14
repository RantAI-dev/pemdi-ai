import { describe, expect, test } from "bun:test";
import { ApiError } from "@/api/client";
import { ERROR_CODES, type ErrorCode } from "@/contracts/api-error";
import { PESAN, pesanGalat, rujukan, teksGalat } from "./galat";

describe("galat", () => {
  test("1: every ErrorCode has an Indonesian judul and pesan, not the English registry text", () => {
    for (const code of Object.keys(ERROR_CODES) as ErrorCode[]) {
      const { judul, pesan } = PESAN[code];
      expect(judul.length).toBeGreaterThan(0);
      expect(pesan.length).toBeGreaterThan(0);
      expect(pesan).not.toBe(ERROR_CODES[code].message);
    }
  });

  test("2: an unknown code with 503 is unavailable", () => {
    expect(pesanGalat(undefined, 503).judul).toBe("Layanan sedang tidak tersedia");
  });

  test("3: invalid_request carries no English words", () => {
    const { judul, pesan } = pesanGalat("invalid_request");
    expect(`${judul} ${pesan}`.toLowerCase()).not.toMatch(/invalid|request/);
  });

  test("4: a code outside the registry falls back to the status without throwing", () => {
    expect(pesanGalat("code_yang_tidak_ada" as ErrorCode, 500)).toEqual(PESAN.internal);
  });

  test("5: rujukan names the requestId, or nothing", () => {
    expect(rujukan("0193abc")).toBe("Rujukan: 0193abc");
    expect(rujukan(undefined)).toBeNull();
  });

  test("6: a code the client guessed for a legacy status gives way to that status", () => {
    expect(pesanGalat("invalid_request", 401)).toEqual(PESAN.unauthenticated);
    expect(pesanGalat("invalid_request", 429)).toEqual(PESAN.rate_limited);
    expect(pesanGalat("invalid_request", 400)).toEqual(PESAN.invalid_request);
    expect(pesanGalat("upstream_failed", 200)).toEqual(PESAN.upstream_failed);
  });

  test("7: teksGalat never shows the server text", () => {
    const e = new ApiError("unavailable", 503, "rid-1", "The service is temporarily unavailable.", "LLM_URL belum diatur.");
    expect(teksGalat(e)).toBe("Layanan sedang tidak tersedia. Coba lagi beberapa saat lagi. Rujukan: rid-1");
    expect(teksGalat(new TypeError("Failed to fetch"))).toBe(`${PESAN.internal.judul}. ${PESAN.internal.pesan}`);
  });
});
