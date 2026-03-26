import { describe, expect, it } from "vitest";

import {
  ApplicationError,
  createAuthError,
  createMalformedResponseError,
  createRateLimitError,
  createTimeoutError,
  createUnknownError,
  createUpstreamHttpError,
  createValidationError
} from "../../src/errors/index.js";

describe("ApplicationError", () => {
  it("serializes a safe structured payload for callers", () => {
    const error = new ApplicationError({
      code: "UPSTREAM_HTTP_ERROR",
      message: "Carrier responded with an unexpected status.",
      carrier: "UPS",
      upstreamStatus: 502,
      details: {
        requestId: "req_123"
      }
    });

    expect(error.toJSON()).toEqual({
      code: "UPSTREAM_HTTP_ERROR",
      message: "Carrier responded with an unexpected status.",
      carrier: "UPS",
      upstreamStatus: 502,
      details: {
        requestId: "req_123"
      }
    });
  });

  it("covers the required carrier integration error categories", () => {
    expect(createValidationError("Invalid rate request").code).toBe("VALIDATION_ERROR");
    expect(createAuthError("OAuth failed", { carrier: "UPS", upstreamStatus: 401 }).code).toBe(
      "AUTH_ERROR"
    );
    expect(
      createRateLimitError("Carrier rate limit exceeded", { carrier: "UPS", upstreamStatus: 429 })
        .code
    ).toBe("RATE_LIMIT_ERROR");
    expect(
      createUpstreamHttpError("Carrier upstream failed", {
        carrier: "UPS",
        upstreamStatus: 503
      }).code
    ).toBe("UPSTREAM_HTTP_ERROR");
    expect(createTimeoutError("Carrier timeout", { carrier: "UPS" }).code).toBe("TIMEOUT_ERROR");
    expect(
      createMalformedResponseError("Carrier response could not be parsed", {
        carrier: "UPS"
      }).code
    ).toBe("MALFORMED_RESPONSE_ERROR");
    expect(createUnknownError().code).toBe("UNKNOWN_ERROR");
  });
});
