import { describe, expect, it } from "vitest";

import type { RateRequest } from "../../../src/domain/index.js";
import { ApplicationError, createTimeoutError } from "../../../src/errors/index.js";
import { UpsCarrierRateProvider } from "../../../src/carriers/ups/index.js";
import {
  StubAuthProvider,
  StubHttpClient,
  createRateRequest,
  createUpsConfig
} from "./test-support.js";

describe("UpsCarrierRateProvider", () => {
  it("validates, authenticates, calls UPS, and returns normalized quotes", async () => {
    const httpClient = new StubHttpClient(async () => ({
      statusCode: 200,
      headers: {},
      body: {
        RateResponse: {
          RatedShipment: [
            {
              Service: {
                Code: "03",
                Description: "Ground"
              },
              RatedShipmentTotalCharges: {
                CurrencyCode: "USD",
                MonetaryValue: "18.50"
              },
              GuaranteedDelivery: {
                BusinessDaysInTransit: "3"
              }
            }
          ]
        }
      }
    }));
    const authProvider = new StubAuthProvider(async () => ({
      accessToken: "token-123"
    }));
    const provider = new UpsCarrierRateProvider(
      httpClient,
      authProvider,
      createUpsConfig(),
      {
        shipperNumber: "ABC123",
        packagingCode: "02"
      }
    );

    const result = await provider.getRates(createRateRequest());

    expect(result).toEqual([
      {
        carrierCode: "UPS",
        serviceLevel: {
          code: "03",
          name: "Ground"
        },
        totalCharge: {
          amount: "18.50",
          currency: "USD"
        },
        transitDays: 3
      }
    ]);
    expect(authProvider.calls).toEqual([{ carrierCode: "UPS" }]);
    expect(httpClient.postCalls[0]).toMatchObject({
      url: "https://wwwcie.ups.com/api/rating/v2409/Shop",
      options: {
        carrier: "UPS",
        timeoutMs: 2500,
        headers: {
          Authorization: "Bearer token-123"
        }
      }
    });
  });

  it("converts invalid internal requests into validation errors", async () => {
    const httpClient = new StubHttpClient(async () => {
      throw new Error("should not be called");
    });
    const authProvider = new StubAuthProvider(async () => ({
      accessToken: "token-123"
    }));
    const provider = new UpsCarrierRateProvider(httpClient, authProvider, createUpsConfig());

    await expect(
      provider.getRates({
        ...createRateRequest(),
        destination: {
          ...createRateRequest().destination,
          postalCode: ""
        }
      })
    ).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      message: "Invalid rate request."
    });
    expect(authProvider.calls).toHaveLength(0);
    expect(httpClient.postCalls).toHaveLength(0);
  });

  it("fails invalid addresses before any external HTTP call", async () => {
    const httpClient = new StubHttpClient(async () => {
      throw new Error("should not be called");
    });
    const authProvider = new StubAuthProvider(async () => ({
      accessToken: "token-123"
    }));
    const provider = new UpsCarrierRateProvider(httpClient, authProvider, createUpsConfig());

    try {
      await provider.getRates({
        ...createRateRequest(),
        origin: {
          ...createRateRequest().origin,
          countryCode: "NGA"
        }
      });
    } catch (error) {
      expect(error).toBeInstanceOf(ApplicationError);
      expect((error as ApplicationError).code).toBe("VALIDATION_ERROR");
      expect((error as ApplicationError).message).toBe("Invalid rate request.");
      expect((error as ApplicationError).details?.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            path: ["origin", "countryCode"]
          })
        ])
      );
    }

    expect(authProvider.calls).toHaveLength(0);
    expect(httpClient.postCalls).toHaveLength(0);
  });

  it("fails invalid parcel dimensions and weight before any external HTTP call", async () => {
    const httpClient = new StubHttpClient(async () => {
      throw new Error("should not be called");
    });
    const authProvider = new StubAuthProvider(async () => ({
      accessToken: "token-123"
    }));
    const provider = new UpsCarrierRateProvider(httpClient, authProvider, createUpsConfig());

    try {
      await provider.getRates({
        ...createRateRequest(),
        parcel: {
          ...createRateRequest().parcel,
          weight: {
            value: 0,
            unit: "kg"
          },
          dimensions: {
            length: -1,
            width: 20,
            height: 10,
            unit: "cm"
          }
        }
      });
    } catch (error) {
      expect(error).toBeInstanceOf(ApplicationError);
      expect((error as ApplicationError).code).toBe("VALIDATION_ERROR");
      expect((error as ApplicationError).details?.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            path: ["parcel", "weight", "value"]
          }),
          expect.objectContaining({
            path: ["parcel", "dimensions", "length"]
          })
        ])
      );
    }

    expect(authProvider.calls).toHaveLength(0);
    expect(httpClient.postCalls).toHaveLength(0);
  });

  it("reports clear validation issues when required fields are missing", async () => {
    const httpClient = new StubHttpClient(async () => {
      throw new Error("should not be called");
    });
    const authProvider = new StubAuthProvider(async () => ({
      accessToken: "token-123"
    }));
    const provider = new UpsCarrierRateProvider(httpClient, authProvider, createUpsConfig());

    try {
      await provider.getRates({
        destination: createRateRequest().destination,
        parcel: createRateRequest().parcel
      } as RateRequest);
    } catch (error) {
      expect(error).toBeInstanceOf(ApplicationError);
      expect((error as ApplicationError).code).toBe("VALIDATION_ERROR");
      expect((error as ApplicationError).message).toBe("Invalid rate request.");
      expect((error as ApplicationError).details?.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            path: ["origin"],
            message: "Required"
          })
        ])
      );
    }

    expect(authProvider.calls).toHaveLength(0);
    expect(httpClient.postCalls).toHaveLength(0);
  });

  it("converts UPS auth failures into structured auth errors", async () => {
    const provider = new UpsCarrierRateProvider(
      new StubHttpClient(async () => {
        throw new Error("should not be called");
      }),
      new StubAuthProvider(async () => {
        throw new ApplicationError({
          code: "AUTH_ERROR",
          message: "OAuth failed",
          carrier: "UPS",
          upstreamStatus: 401
        });
      }),
      createUpsConfig()
    );

    await expect(provider.getRates(createRateRequest())).rejects.toMatchObject({
      code: "AUTH_ERROR",
      carrier: "UPS",
      upstreamStatus: 401
    });
  });

  it("converts UPS HTTP 429 responses into rate limit errors", async () => {
    const httpClient = new StubHttpClient(async () => {
      throw new ApplicationError({
        code: "UPSTREAM_HTTP_ERROR",
        message: "Carrier API request failed.",
        carrier: "UPS",
        upstreamStatus: 429,
        details: {
          responseBody: JSON.stringify({
            response: {
              errors: [
                {
                  code: "429001",
                  message: "Rate limit exceeded."
                }
              ]
            }
          })
        }
      });
    });
    const provider = new UpsCarrierRateProvider(
      httpClient,
      new StubAuthProvider(async () => ({
        accessToken: "token-123"
      })),
      createUpsConfig()
    );

    await expect(provider.getRates(createRateRequest())).rejects.toMatchObject({
      code: "RATE_LIMIT_ERROR",
      carrier: "UPS",
      upstreamStatus: 429,
      message: "Rate limit exceeded."
    });
  });

  it("converts malformed UPS responses into structured malformed response errors", async () => {
    const provider = new UpsCarrierRateProvider(
      new StubHttpClient(async () => ({
        statusCode: 200,
        headers: {},
        body: {
          RateResponse: {
            RatedShipment: []
          }
        }
      })),
      new StubAuthProvider(async () => ({
        accessToken: "token-123"
      })),
      createUpsConfig()
    );

    await expect(provider.getRates(createRateRequest())).rejects.toMatchObject({
      code: "MALFORMED_RESPONSE_ERROR",
      carrier: "UPS"
    });
  });

  it("preserves timeout errors from the HTTP layer", async () => {
    const provider = new UpsCarrierRateProvider(
      new StubHttpClient(async () => {
        throw createTimeoutError("Carrier API request timed out.", {
          carrier: "UPS"
        });
      }),
      new StubAuthProvider(async () => ({
        accessToken: "token-123"
      })),
      createUpsConfig()
    );

    await expect(provider.getRates(createRateRequest())).rejects.toMatchObject({
      code: "TIMEOUT_ERROR",
      carrier: "UPS"
    });
  });
});
