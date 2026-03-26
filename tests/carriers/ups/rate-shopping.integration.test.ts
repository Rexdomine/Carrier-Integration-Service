import { describe, expect, it } from "vitest";

import { rateQuoteSchema } from "../../../src/domain/index.js";
import {
  UpsCarrierRateProvider,
  UpsOAuthClient,
  upsOAuthResponseSchema,
  upsRateResponseSchema
} from "../../../src/carriers/ups/index.js";
import {
  StubHttpClient,
  createRateRequest,
  createUpsConfig,
  readUpsJsonFixture
} from "./test-support.js";

describe("UPS rate shopping flow", () => {
  it("maps the request, acquires OAuth, calls UPS, and returns normalized quotes", async () => {
    const oauthFixture = upsOAuthResponseSchema.parse(readUpsJsonFixture("oauth-success.json"));
    const ratingFixture = upsRateResponseSchema.parse(readUpsJsonFixture("rating-success.json"));
    const upsConfig = createUpsConfig();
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
    const provider = new UpsCarrierRateProvider(httpClient, authClient, upsConfig, {
      shipperNumber: "ABC123",
      packagingCode: "02"
    });

    const result = await provider.getRates(createRateRequest());

    expect(httpClient.postCalls).toHaveLength(2);
    expect(httpClient.postCalls[0]).toMatchObject({
      url: "https://wwwcie.ups.com/security/v1/oauth/token",
      options: {
        carrier: "UPS",
        headers: {
          "content-type": "application/x-www-form-urlencoded"
        },
        body: "grant_type=client_credentials"
      }
    });
    expect(httpClient.postCalls[1]).toMatchObject({
      url: "https://wwwcie.ups.com/api/rating/v2409/Shop",
      options: {
        carrier: "UPS",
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
    expect("RateResponse" in result[0]!).toBe(false);
    expect("RatedShipmentTotalCharges" in result[0]!).toBe(false);
    expect("Service" in result[0]!).toBe(false);
  });
});
