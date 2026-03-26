import { describe, expect, it } from "vitest";

import { UpsOAuthClient } from "../../../src/carriers/ups/index.js";
import { StubHttpClient, createUpsConfig } from "./test-support.js";

describe("UPS OAuth token lifecycle", () => {
  it("acquires on first use, reuses while valid, and refreshes after expiry threshold", async () => {
    let now = 1_000;
    let issuedTokenCount = 0;
    const upsConfig = createUpsConfig();
    const httpClient = new StubHttpClient(async (url) => {
      expect(url).toBe(upsConfig.authUrl);

      issuedTokenCount += 1;

      return {
        statusCode: 200,
        headers: {},
        body: {
          access_token: `token-${issuedTokenCount}`,
          token_type: "Bearer",
          expires_in: 10
        }
      };
    });
    const authClient = new UpsOAuthClient(httpClient, upsConfig, () => now);

    const firstToken = await authClient.getAccessToken();

    expect(firstToken).toBe("token-1");
    expect(httpClient.postCalls).toHaveLength(1);

    now = 9_999;
    const reusedToken = await authClient.getAccessToken();

    expect(reusedToken).toBe("token-1");
    expect(httpClient.postCalls).toHaveLength(1);

    now = 10_000;
    const refreshedToken = await authClient.getAccessToken();

    expect(refreshedToken).toBe("token-2");
    expect(httpClient.postCalls).toHaveLength(2);
  });
});
