import { describe, expect, it } from "vitest";

import { CarrierProviderRegistry } from "../../src/carriers/index.js";
import { ApplicationError, createTimeoutError, createUpstreamHttpError } from "../../src/errors/index.js";
import type { HttpResponse } from "../../src/http/index.js";
import { RateShoppingService } from "../../src/services/index.js";
import { UpsCarrierRateProvider, UpsOAuthClient } from "../../src/carriers/ups/index.js";
import {
  StubHttpClient,
  createRateRequest,
  createUpsConfig,
  readUpsFixtureText,
  readUpsJsonFixture
} from "../carriers/ups/test-support.js";

function createUpsRateShoppingService(
  postHandler: (url: string, options?: Record<string, unknown>) => Promise<HttpResponse<unknown>>
) {
  const upsConfig = createUpsConfig();
  let authCallCount = 0;
  let ratingCallCount = 0;

  const httpClient = new StubHttpClient(async (url, options) => {
    if (url === upsConfig.authUrl) {
      authCallCount += 1;
    }

    if (url === upsConfig.ratingUrl) {
      ratingCallCount += 1;
    }

    return postHandler(url, options);
  });

  const authClient = new UpsOAuthClient(httpClient, upsConfig, () => 1_000);
  const rateProvider = new UpsCarrierRateProvider(httpClient, authClient, upsConfig, {
    shipperNumber: "ABC123",
    packagingCode: "02"
  });
  const service = new RateShoppingService(new CarrierProviderRegistry([rateProvider]));

  return {
    service,
    getCounts() {
      return { authCallCount, ratingCallCount };
    },
    upsConfig
  };
}

describe("UPS rates error flow", () => {
  it("returns a structured error for a 400 UPS rating response", async () => {
    const oauthFixture = readUpsJsonFixture("oauth-success.json");
    const rating400Fixture = readUpsFixtureText("rating-400.json");
    const { service, upsConfig } = createUpsRateShoppingService(async (url) => {
      if (url === upsConfig.authUrl) {
        return {
          statusCode: 200,
          headers: {},
          body: oauthFixture
        };
      }

      throw createUpstreamHttpError("Carrier API request failed.", {
        carrier: "UPS",
        upstreamStatus: 400,
        details: {
          responseBody: rating400Fixture
        }
      });
    });

    await expect(service.getRates("UPS", createRateRequest())).rejects.toMatchObject({
      code: "UPSTREAM_HTTP_ERROR",
      carrier: "UPS",
      upstreamStatus: 400,
      message:
        "The requested service is unavailable between the selected origin and destination."
    });
    const error = await service.getRates("UPS", createRateRequest()).catch((caughtError) => caughtError);

    expect(error).toBeInstanceOf(ApplicationError);
    expect((error as ApplicationError).details?.responseBody).toBe(rating400Fixture);
  });

  it("returns a structured error for a 500 UPS rating response", async () => {
    const oauthFixture = readUpsJsonFixture("oauth-success.json");
    const rating500Fixture = readUpsFixtureText("rating-500.json");
    const { service, upsConfig } = createUpsRateShoppingService(async (url) => {
      if (url === upsConfig.authUrl) {
        return {
          statusCode: 200,
          headers: {},
          body: oauthFixture
        };
      }

      throw createUpstreamHttpError("Carrier API request failed.", {
        carrier: "UPS",
        upstreamStatus: 500,
        details: {
          responseBody: rating500Fixture
        }
      });
    });

    await expect(service.getRates("UPS", createRateRequest())).rejects.toMatchObject({
      code: "UPSTREAM_HTTP_ERROR",
      carrier: "UPS",
      upstreamStatus: 500,
      message: "An internal application error has occurred. Please try again later."
    });
  });

  it("returns a structured auth error when OAuth fails", async () => {
    const { service, getCounts } = createUpsRateShoppingService(async () => {
      throw createUpstreamHttpError("Unauthorized", {
        carrier: "UPS",
        upstreamStatus: 401,
        details: {
          responseBody: JSON.stringify({
            response: {
              errors: [
                {
                  code: "250002",
                  message: "Invalid Authentication Information."
                }
              ]
            }
          })
        }
      });
    });

    await expect(service.getRates("UPS", createRateRequest())).rejects.toMatchObject({
      code: "AUTH_ERROR",
      carrier: "UPS",
      upstreamStatus: 401,
      message: "UPS authentication request failed."
    });

    expect(getCounts()).toEqual({
      authCallCount: 1,
      ratingCallCount: 0
    });
  });

  it("returns a structured timeout error when the UPS request times out", async () => {
    const oauthFixture = readUpsJsonFixture("oauth-success.json");
    const { service, upsConfig } = createUpsRateShoppingService(async (url) => {
      if (url === upsConfig.authUrl) {
        return {
          statusCode: 200,
          headers: {},
          body: oauthFixture
        };
      }

      throw createTimeoutError("Carrier API request timed out.", {
        carrier: "UPS",
        details: {
          timeoutMs: upsConfig.timeouts.rateMs
        }
      });
    });

    await expect(service.getRates("UPS", createRateRequest())).rejects.toMatchObject({
      code: "TIMEOUT_ERROR",
      carrier: "UPS",
      message: "Carrier API request timed out."
    });
  });

  it("returns a structured malformed-response error for invalid UPS JSON", async () => {
    const oauthFixture = readUpsJsonFixture("oauth-success.json");
    const malformedFixture = readUpsJsonFixture("malformed.json");
    const { service, upsConfig } = createUpsRateShoppingService(async (url) => {
      if (url === upsConfig.authUrl) {
        return {
          statusCode: 200,
          headers: {},
          body: oauthFixture
        };
      }

      return {
        statusCode: 200,
        headers: {},
        body: malformedFixture
      };
    });

    await expect(service.getRates("UPS", createRateRequest())).rejects.toMatchObject({
      code: "MALFORMED_RESPONSE_ERROR",
      carrier: "UPS",
      message: "UPS rating response is invalid."
    });
    const error = await service.getRates("UPS", createRateRequest()).catch((caughtError) => caughtError);

    expect(error).toBeInstanceOf(ApplicationError);
    expect((error as ApplicationError).details?.body).toEqual(malformedFixture);
  });
});
