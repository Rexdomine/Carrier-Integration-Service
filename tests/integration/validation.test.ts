import { describe, expect, it } from "vitest";

import { CarrierProviderRegistry } from "../../src/carriers/index.js";
import type { RateRequest } from "../../src/domain/index.js";
import { ApplicationError } from "../../src/errors/index.js";
import { RateShoppingService } from "../../src/services/index.js";
import { UpsCarrierRateProvider, UpsOAuthClient } from "../../src/carriers/ups/index.js";
import {
  StubHttpClient,
  createRateRequest,
  createUpsConfig
} from "../carriers/ups/test-support.js";

function createValidationHarness() {
  const upsConfig = createUpsConfig();
  let externalCallCount = 0;

  const httpClient = new StubHttpClient(async () => {
    externalCallCount += 1;
    throw new Error("External HTTP client should not be called for invalid requests.");
  });

  const authClient = new UpsOAuthClient(httpClient, upsConfig, () => 1_000);
  const rateProvider = new UpsCarrierRateProvider(httpClient, authClient, upsConfig, {
    shipperNumber: "ABC123",
    packagingCode: "02"
  });
  const service = new RateShoppingService(new CarrierProviderRegistry([rateProvider]));

  return {
    httpClient,
    service,
    getExternalCallCount() {
      return externalCallCount;
    }
  };
}

describe("carrier integration validation", () => {
  it("fails before any external call when the origin address is invalid", async () => {
    const { httpClient, service, getExternalCallCount } = createValidationHarness();

    await expect(
      service.getRates("UPS", {
        ...createRateRequest(),
        origin: {
          ...createRateRequest().origin,
          countryCode: "NGA"
        }
      })
    ).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      message: "Invalid rate request."
    });

    expect(getExternalCallCount()).toBe(0);
    expect(httpClient.postCalls).toHaveLength(0);
  });

  it("fails before any external call when parcel weight is invalid", async () => {
    const { httpClient, service, getExternalCallCount } = createValidationHarness();

    await expect(
      service.getRates("UPS", {
        ...createRateRequest(),
        parcel: {
          ...createRateRequest().parcel,
          weight: {
            value: 0,
            unit: "kg"
          }
        }
      })
    ).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      message: "Invalid rate request."
    });

    expect(getExternalCallCount()).toBe(0);
    expect(httpClient.postCalls).toHaveLength(0);
  });

  it("fails before any external call when required fields are missing", async () => {
    const { httpClient, service, getExternalCallCount } = createValidationHarness();
    const request = {
      destination: createRateRequest().destination,
      parcel: createRateRequest().parcel
    } as RateRequest;

    const error = await service.getRates("UPS", request).catch((caughtError) => caughtError);

    expect(error).toBeInstanceOf(ApplicationError);
    expect(error).toMatchObject({
      code: "VALIDATION_ERROR",
      message: "Invalid rate request."
    });

    expect(getExternalCallCount()).toBe(0);
    expect(httpClient.postCalls).toHaveLength(0);
  });
});
