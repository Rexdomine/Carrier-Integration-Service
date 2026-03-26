import { describe, expect, it } from "vitest";

import {
  CarrierProviderRegistry,
  type CarrierRateProvider
} from "../../src/carriers/index.js";
import type { RateRequest, RateQuote } from "../../src/domain/index.js";
import { RateShoppingService } from "../../src/services/index.js";

class FakeCarrierProvider implements CarrierRateProvider {
  constructor(
    readonly carrierCode: CarrierRateProvider["carrierCode"],
    private readonly quotes: RateQuote[]
  ) {}

  async getRates(_request: RateRequest): Promise<RateQuote[]> {
    return this.quotes;
  }
}

function createRateRequest(): RateRequest {
  return {
    origin: {
      addressLine1: "123 Origin St",
      city: "Lagos",
      postalCode: "100001",
      countryCode: "NG"
    },
    destination: {
      addressLine1: "456 Destination Ave",
      city: "Austin",
      stateOrProvinceCode: "TX",
      postalCode: "78701",
      countryCode: "US"
    },
    parcel: {
      weight: {
        value: 2.5,
        unit: "kg"
      }
    }
  };
}

describe("RateShoppingService", () => {
  it("routes a normalized rate request to the selected carrier provider", async () => {
    const service = new RateShoppingService(
      new CarrierProviderRegistry([
        new FakeCarrierProvider("UPS", [
          {
            carrierCode: "UPS",
            totalCharge: {
              amount: "18.50",
              currency: "USD"
            }
          }
        ]),
        new FakeCarrierProvider("FEDEX", [
          {
            carrierCode: "FEDEX",
            totalCharge: {
              amount: "19.25",
              currency: "USD"
            }
          }
        ])
      ])
    );

    const result = await service.getRates("UPS", createRateRequest());

    expect(result).toEqual([
      {
        carrierCode: "UPS",
        totalCharge: {
          amount: "18.50",
          currency: "USD"
        }
      }
    ]);
  });

  it("keeps callers independent of carrier-specific provider details", async () => {
    const service = new RateShoppingService(
      new CarrierProviderRegistry([
        new FakeCarrierProvider("DHL", [
          {
            carrierCode: "DHL",
            serviceLevel: {
              code: "EXPRESS",
              name: "Express"
            },
            totalCharge: {
              amount: "22.00",
              currency: "USD"
            }
          }
        ])
      ])
    );

    const result = await service.getRates("DHL", createRateRequest());

    expect(result[0]?.carrierCode).toBe("DHL");
    expect("RateResponse" in result[0]!).toBe(false);
    expect("RatedShipment" in result[0]!).toBe(false);
  });

  it("fails with a structured validation error when the carrier is not registered", async () => {
    const service = new RateShoppingService(new CarrierProviderRegistry([]));

    await expect(service.getRates("USPS", createRateRequest())).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      details: {
        carrierCode: "USPS"
      }
    });
  });
});
