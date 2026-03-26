import { describe, expect, it } from "vitest";

import { CarrierProviderRegistry } from "../../../src/carriers/index.js";
import {
  ApplicationError,
  createTimeoutError,
  createUpstreamHttpError
} from "../../../src/errors/index.js";
import type { HttpResponse } from "../../../src/http/index.js";
import { RateShoppingService } from "../../../src/services/index.js";
import { UpsCarrierRateProvider, UpsOAuthClient } from "../../../src/carriers/ups/index.js";
import {
  StubHttpClient,
  createRateRequest,
  createUpsConfig,
  readUpsFixtureText,
  readUpsJsonFixture
} from "./test-support.js";

function createUpsRateShoppingService(
  postHandler: (url: string, options?: Record<string, unknown>) => Promise<HttpResponse<unknown>>
) {
  const upsConfig = createUpsConfig();
  const httpClient = new StubHttpClient(postHandler);
  const authClient = new UpsOAuthClient(httpClient, upsConfig, () => 1_000);
  const rateProvider = new UpsCarrierRateProvider(httpClient, authClient, upsConfig, {
    shipperNumber: "ABC123",
    packagingCode: "02"
  });
  const registry = new CarrierProviderRegistry([rateProvider]);

  return {
    httpClient,
    service: new RateShoppingService(registry),
    upsConfig
  };
}

describe("UPS carrier integration error handling", () => {
  it("throws a structured upstream error for a 400 rating response", async () => {
    const oauthFixture = readUpsJsonFixture("oauth-success.json");
    const errorFixture = readUpsFixtureText("rating-400.json");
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
          responseBody: errorFixture
        }
      });
    });

    await expect(service.getRates("UPS", createRateRequest())).rejects.toMatchObject({
      code: "UPSTREAM_HTTP_ERROR",
      carrier: "UPS",
      upstreamStatus: 400,
      message:
        "The requested service is unavailable between the selected origin and destination.",
      details: {
        upsErrorCode: "111210",
        responseBody: errorFixture
      }
    });
  });

  it("throws a structured upstream error for a 500 rating response", async () => {
    const oauthFixture = readUpsJsonFixture("oauth-success.json");
    const errorFixture = readUpsFixtureText("rating-500.json");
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
          responseBody: errorFixture
        }
      });
    });

    await expect(service.getRates("UPS", createRateRequest())).rejects.toMatchObject({
      code: "UPSTREAM_HTTP_ERROR",
      carrier: "UPS",
      upstreamStatus: 500,
      message: "An internal application error has occurred. Please try again later.",
      details: {
        upsErrorCode: "250003",
        responseBody: errorFixture
      }
    });
  });

  it("throws a structured auth error when UPS authentication fails", async () => {
    const { service } = createUpsRateShoppingService(async () => {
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
      message: "UPS authentication request failed.",
      details: {
        causeCode: "UPSTREAM_HTTP_ERROR"
      }
    });
  });

  it("throws a structured timeout error when the UPS call times out", async () => {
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
      message: "Carrier API request timed out.",
      details: {
        timeoutMs: upsConfig.timeouts.rateMs
      }
    });
  });

  it("throws a structured malformed response error for an invalid UPS response body", async () => {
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

    try {
      await service.getRates("UPS", createRateRequest());
    } catch (error) {
      expect(error).toBeInstanceOf(ApplicationError);
      expect((error as ApplicationError).details?.body).toEqual(malformedFixture);
    }
  });
});
