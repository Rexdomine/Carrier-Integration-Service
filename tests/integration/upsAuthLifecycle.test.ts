import { describe, expect, it } from "vitest";

import { CarrierProviderRegistry } from "../../src/carriers/index.js";
import { RateShoppingService } from "../../src/services/index.js";
import {
  UpsCarrierRateProvider,
  UpsOAuthClient,
  upsRateResponseSchema
} from "../../src/carriers/ups/index.js";
import {
  StubHttpClient,
  createRateRequest,
  createUpsConfig,
  readUpsJsonFixture
} from "../carriers/ups/test-support.js";

function createUpsAuthLifecycleHarness() {
  const upsConfig = createUpsConfig();
  const ratingFixture = upsRateResponseSchema.parse(readUpsJsonFixture("rating-success.json"));
  let now = 1_000;
  let authTokenCount = 0;
  let authCallCount = 0;
  let ratingCallCount = 0;

  const httpClient = new StubHttpClient(async (url, options) => {
    if (url === upsConfig.authUrl) {
      authCallCount += 1;
      authTokenCount += 1;

      return {
        statusCode: 200,
        headers: {},
        body: {
          access_token: `token-${authTokenCount}`,
          token_type: "Bearer",
          expires_in: 10
        }
      };
    }

    if (url === upsConfig.ratingUrl) {
      ratingCallCount += 1;

      return {
        statusCode: 200,
        headers: {},
        body: ratingFixture
      };
    }

    throw new Error(`Unexpected URL: ${url}`);
  });

  const authClient = new UpsOAuthClient(httpClient, upsConfig, () => now);
  const rateProvider = new UpsCarrierRateProvider(httpClient, authClient, upsConfig, {
    shipperNumber: "ABC123",
    packagingCode: "02"
  });
  const service = new RateShoppingService(new CarrierProviderRegistry([rateProvider]));

  return {
    service,
    httpClient,
    advanceTo(value: number) {
      now = value;
    },
    getCounts() {
      return {
        authCallCount,
        ratingCallCount
      };
    }
  };
}

describe("UPS auth lifecycle through service layer", () => {
  it("acquires an OAuth token on first rate request", async () => {
    const harness = createUpsAuthLifecycleHarness();

    await harness.service.getRates("UPS", createRateRequest());

    expect(harness.getCounts()).toEqual({
      authCallCount: 1,
      ratingCallCount: 1
    });
    expect(harness.httpClient.postCalls[0]).toMatchObject({
      url: "https://wwwcie.ups.com/security/v1/oauth/token",
      options: {
        body: "grant_type=client_credentials"
      }
    });
    expect(harness.httpClient.postCalls[1]).toMatchObject({
      url: "https://wwwcie.ups.com/api/rating/v2409/Shop",
      options: {
        headers: {
          Authorization: "Bearer token-1"
        }
      }
    });
  });

  it("reuses a valid cached token on subsequent requests", async () => {
    const harness = createUpsAuthLifecycleHarness();

    await harness.service.getRates("UPS", createRateRequest());
    harness.advanceTo(9_999);
    await harness.service.getRates("UPS", createRateRequest());

    expect(harness.getCounts()).toEqual({
      authCallCount: 1,
      ratingCallCount: 2
    });
    expect(harness.httpClient.postCalls[1]).toMatchObject({
      url: "https://wwwcie.ups.com/api/rating/v2409/Shop",
      options: {
        headers: {
          Authorization: "Bearer token-1"
        }
      }
    });
    expect(harness.httpClient.postCalls[2]).toMatchObject({
      url: "https://wwwcie.ups.com/api/rating/v2409/Shop",
      options: {
        headers: {
          Authorization: "Bearer token-1"
        }
      }
    });
  });

  it("refreshes the token after expiry", async () => {
    const harness = createUpsAuthLifecycleHarness();

    await harness.service.getRates("UPS", createRateRequest());
    harness.advanceTo(10_000);
    await harness.service.getRates("UPS", createRateRequest());

    expect(harness.getCounts()).toEqual({
      authCallCount: 2,
      ratingCallCount: 2
    });
    expect(harness.httpClient.postCalls[1]).toMatchObject({
      url: "https://wwwcie.ups.com/api/rating/v2409/Shop",
      options: {
        headers: {
          Authorization: "Bearer token-1"
        }
      }
    });
    expect(harness.httpClient.postCalls[2]).toMatchObject({
      url: "https://wwwcie.ups.com/security/v1/oauth/token"
    });
    expect(harness.httpClient.postCalls[3]).toMatchObject({
      url: "https://wwwcie.ups.com/api/rating/v2409/Shop",
      options: {
        headers: {
          Authorization: "Bearer token-2"
        }
      }
    });
  });
});
