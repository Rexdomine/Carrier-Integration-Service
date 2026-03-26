import { describe, expect, it } from "vitest";

import {
  upsErrorResponseSchema,
  upsOAuthResponseSchema,
  upsRateRequestSchema,
  upsRateResponseSchema
} from "../../../src/carriers/ups/index.js";

describe("upsOAuthResponseSchema", () => {
  it("parses the OAuth token response subset", () => {
    const result = upsOAuthResponseSchema.parse({
      access_token: "token-123",
      token_type: "Bearer",
      expires_in: 3600,
      scope: "rating"
    });

    expect(result.access_token).toBe("token-123");
    expect(result.expires_in).toBe(3600);
  });
});

describe("upsRateRequestSchema", () => {
  it("parses the minimal rating request subset used by this service", () => {
    const result = upsRateRequestSchema.parse({
      RateRequest: {
        Shipment: {
          Shipper: {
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
    });

    expect(result.RateRequest.Shipment.Service?.Code).toBe("03");
  });
});

describe("upsRateResponseSchema", () => {
  it("parses the rating response subset for normalized quoting", () => {
    const result = upsRateResponseSchema.parse({
      RateResponse: {
        Response: {
          ResponseStatus: {
            Code: "1",
            Description: "Success"
          }
        },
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
    });

    const ratedShipments = Array.isArray(result.RateResponse.RatedShipment)
      ? result.RateResponse.RatedShipment
      : [result.RateResponse.RatedShipment];

    expect(ratedShipments[0]?.RatedShipmentTotalCharges.MonetaryValue).toBe("18.50");
  });
});

describe("upsErrorResponseSchema", () => {
  it("parses the documented UPS error envelope", () => {
    const result = upsErrorResponseSchema.parse({
      response: {
        errors: [
          {
            code: "250002",
            message: "Invalid Authentication Information."
          }
        ]
      }
    });

    expect(result.response.errors[0]?.code).toBe("250002");
  });
});
