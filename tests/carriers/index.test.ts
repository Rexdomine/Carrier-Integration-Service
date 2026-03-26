import { describe, expect, it } from "vitest";

import type {
  CarrierAuthProvider,
  CarrierRateProvider
} from "../../src/carriers/index.js";
import { CarrierProviderRegistry } from "../../src/carriers/index.js";
import type { CarrierCode, RateRequest, RateQuote } from "../../src/domain/index.js";

class StaticAuthProvider implements CarrierAuthProvider {
  async authenticate() {
    return {
      accessToken: "token",
      headers: {
        Authorization: "Bearer token"
      }
    };
  }
}

class FakeCarrierProvider implements CarrierRateProvider {
  readonly carrierCode = "UPS";
  readonly authProvider = new StaticAuthProvider();

  async getRates(_request: RateRequest): Promise<RateQuote[]> {
    return [
      {
        carrierCode: this.carrierCode,
        serviceLevel: {
          code: "GROUND",
          name: "Ground"
        },
        totalCharge: {
          amount: "12.99",
          currency: "USD"
        },
        transitDays: 4
      }
    ];
  }
}

describe("carrier abstractions", () => {
  it("supports resolving carrier providers without changing service contracts", async () => {
    const registry = new CarrierProviderRegistry([new FakeCarrierProvider()]);
    const provider = registry.resolve("UPS");

    const rates = await provider.getRates({
      origin: {
        addressLine1: "123 Origin St",
        city: "Lagos",
        postalCode: "100001",
        countryCode: "NG"
      },
      destination: {
        addressLine1: "456 Destination Ave",
        city: "Chicago",
        stateOrProvinceCode: "IL",
        postalCode: "60601",
        countryCode: "US"
      },
      parcel: {
        weight: {
          value: 1.5,
          unit: "kg"
        }
      }
    });

    expect(rates).toHaveLength(1);
    expect(rates[0]?.carrierCode).toBe("UPS");
  });

  it("throws a structured error for unsupported carriers", () => {
    const registry = new CarrierProviderRegistry();

    expect(() => registry.resolve("USPS" as CarrierCode)).toThrowError(/Unsupported carrier code/);
  });

  it("allows future carriers to be added via registration", () => {
    const registry = new CarrierProviderRegistry();
    const provider = new FakeCarrierProvider();

    registry.register(provider);

    expect(registry.resolve("UPS")).toBe(provider);
  });

  it("rejects duplicate provider registration for the same carrier", () => {
    const registry = new CarrierProviderRegistry([new FakeCarrierProvider()]);

    expect(() => registry.register(new FakeCarrierProvider())).toThrowError(
      /Carrier provider already registered/
    );
  });
});
