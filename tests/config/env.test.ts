import { describe, expect, it } from "vitest";
import { ZodError } from "zod";

import { parseConfig } from "../../src/config/env.js";

describe("parseConfig", () => {
  it("parses and exports typed UPS configuration from environment variables", () => {
    const config = parseConfig({
      NODE_ENV: "test",
      PORT: "4000",
      UPS_OAUTH_CLIENT_ID: "client-id",
      UPS_OAUTH_CLIENT_SECRET: "client-secret",
      UPS_AUTH_URL: "https://wwwcie.ups.com/security/v1/oauth/token",
      UPS_RATING_URL: "https://wwwcie.ups.com/api/rating/v2409/Shop",
      UPS_AUTH_TIMEOUT_MS: "1500",
      UPS_RATE_TIMEOUT_MS: "2500"
    });

    expect(config.app.nodeEnv).toBe("test");
    expect(config.app.port).toBe(4000);
    expect(config.ups.oauthClientId).toBe("client-id");
    expect(config.ups.timeouts.authMs).toBe(1500);
    expect(config.ups.timeouts.rateMs).toBe(2500);
  });

  it("rejects missing required UPS credentials", () => {
    expect(() =>
      parseConfig({
        NODE_ENV: "development",
        PORT: "3000",
        UPS_AUTH_URL: "https://wwwcie.ups.com/security/v1/oauth/token",
        UPS_RATING_URL: "https://wwwcie.ups.com/api/rating/v2409/Shop"
      })
    ).toThrow(ZodError);
  });
});
