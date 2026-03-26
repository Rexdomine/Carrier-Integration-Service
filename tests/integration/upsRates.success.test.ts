import { describe, expect, it } from "vitest";

import { CarrierProviderRegistry } from "../../src/carriers/index.js";
import { rateQuoteSchema } from "../../src/domain/index.js";
import { RateShoppingService } from "../../src/services/index.js";
import {
  UpsCarrierRateProvider,
  UpsOAuthClient,
  upsOAuthResponseSchema,
  upsRateResponseSchema
} from "../../src/carriers/ups/index.js";
import {
  StubHttpClient,
  createRateRequest,
  createUpsConfig,
  readUpsJsonFixture
} from "../carriers/ups/test-support.js";

function createUpsRateShoppingService() {
  const upsConfig = createUpsConfig();
  const oauthFixture = upsOAuthResponseSchema.parse(readUpsJsonFixture("oauth-success.json"));
  const ratingFixture = upsRateResponseSchema.parse(readUpsJsonFixture("rating-success.json"));
  const httpClient = new StubHttpClient(async (url) => {
    if (url === upsConfig.authUrl) {
      return {
        statusCode: 200,
        headers: {},
        body: oauthFixture
      };
    }

    if (url === upsConfig.ratingUrl) {
      return {
        statusCode: 200,
        headers: {},
        body: ratingFixture
      };
    }

    throw new Error(`Unexpected URL: ${url}`);
  });
  const authClient = new UpsOAuthClient(httpClient, upsConfig, () => 1_000);
  const upsProvider = new UpsCarrierRateProvider(httpClient, authClient, upsConfig, {
    shipperNumber: "ABC123",
    packagingCode: "02"
  });
  const service = new RateShoppingService(new CarrierProviderRegistry([upsProvider]));

  return {
    httpClient,
    oauthFixture,
    service
  };
}

describe("UPS rates success flow", () => {
  it("builds the correct UPS request payload from a normalized rate request", async () => {
    const { httpClient, oauthFixture, service } = createUpsRateShoppingService();

    await service.getRates("UPS", createRateRequest());

    expect(httpClient.postCalls).toHaveLength(2);
    expect(httpClient.postCalls[0]).toMatchObject({
      options: {
        headers: {
          "content-type": "application/x-www-form-urlencoded"
        },
        body: "grant_type=client_credentials"
      }
    });
    expect(httpClient.postCalls[1]).toMatchObject({
      options: {
        headers: {
          Authorization: `Bearer ${oauthFixture.access_token}`
        },
        body: {
          RateRequest: {
            Shipment: {
              Shipper: {
                ShipperNumber: "ABC123",
                Address: {
                  AddressLine: ["123 Origin St"],
                  City: "Lagos",
                  PostalCode: "100001",
                  CountryCode: "NG"
                }
              },
              ShipTo: {
                Address: {
                  AddressLine: ["456 Destination Ave"],
                  City: "Austin",
                  StateProvinceCode: "TX",
                  PostalCode: "78701",
                  CountryCode: "US"
                }
              },
              Service: {
                Code: "03"
              },
              Package: {
                PackagingType: {
                  Code: "02"
                },
                Dimensions: {
                  UnitOfMeasurement: {
                    Code: "CM"
                  },
                  Length: "30",
                  Width: "20",
                  Height: "10"
                },
                PackageWeight: {
                  UnitOfMeasurement: {
                    Code: "KGS"
                  },
                  Weight: "2.5"
                }
              }
            }
          }
        }
      }
    });
  });

  it("returns normalized rate quotes from a successful UPS rating response", async () => {
    const { service } = createUpsRateShoppingService();

    const result = await service.getRates("UPS", createRateRequest());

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
      },
      {
        carrierCode: "UPS",
        serviceLevel: {
          code: "02",
          name: "2nd Day Air"
        },
        totalCharge: {
          amount: "29.10",
          currency: "USD"
        },
        transitDays: 2
      }
    ]);
    expect(result.map((quote) => rateQuoteSchema.parse(quote))).toEqual(result);
  });

  it("does not leak raw UPS response fields to the caller", async () => {
    const { service } = createUpsRateShoppingService();

    const result = await service.getRates("UPS", createRateRequest());

    expect("RateResponse" in result[0]!).toBe(false);
    expect("RatedShipmentTotalCharges" in result[0]!).toBe(false);
    expect("GuaranteedDelivery" in result[0]!).toBe(false);
    expect("Service" in result[0]!).toBe(false);
  });

  it("truncates carrier-specific details and returns only normalized quote fields", async () => {
    const { service } = createUpsRateShoppingService();

    const result = await service.getRates("UPS", createRateRequest());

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
      },
      {
        carrierCode: "UPS",
        serviceLevel: {
          code: "02",
          name: "2nd Day Air"
        },
        totalCharge: {
          amount: "29.10",
          currency: "USD"
        },
        transitDays: 2
      }
    ]);

    for (const quote of result) {
      expect(Object.keys(quote).sort()).toEqual([
        "carrierCode",
        "serviceLevel",
        "totalCharge",
        "transitDays"
      ]);
      expect("RateResponse" in quote).toBe(false);
      expect("RatedShipment" in quote).toBe(false);
      expect("RatedShipmentTotalCharges" in quote).toBe(false);
      expect("GuaranteedDelivery" in quote).toBe(false);
      expect("Service" in quote).toBe(false);
    }
  });
});
