import { describe, expect, it } from "vitest";

import {
  rateQuoteSchema,
  rateRequestSchema,
  structuredCarrierErrorSchema
} from "../../src/domain/index.js";

describe("rateRequestSchema", () => {
  it("accepts a generic multi-carrier rate request", () => {
    const result = rateRequestSchema.parse({
      origin: {
        addressLine1: "123 Origin St",
        city: "Lagos",
        postalCode: "100001",
        countryCode: "ng"
      },
      destination: {
        addressLine1: "456 Destination Ave",
        city: "Austin",
        stateOrProvinceCode: "TX",
        postalCode: "78701",
        countryCode: "us"
      },
      parcel: {
        weight: {
          value: 2.5,
          unit: "kg"
        },
        dimensions: {
          length: 30,
          width: 20,
          height: 10,
          unit: "cm"
        }
      },
      serviceLevel: {
        code: "EXPRESS",
        name: "Express"
      }
    });

    expect(result.origin.countryCode).toBe("NG");
    expect(result.destination.countryCode).toBe("US");
    expect(result.serviceLevel?.code).toBe("EXPRESS");
  });
});

describe("rateQuoteSchema", () => {
  it("normalizes a carrier quote to internal fields", () => {
    const result = rateQuoteSchema.parse({
      carrierCode: "UPS",
      serviceLevel: {
        code: "GROUND"
      },
      totalCharge: {
        amount: "18.50",
        currency: "usd"
      },
      transitDays: 3,
      deliveryEstimate: "2026-03-30T12:00:00.000Z",
      quoteReference: "quote_123"
    });

    expect(result.totalCharge.currency).toBe("USD");
    expect(result.transitDays).toBe(3);
  });
});

describe("structuredCarrierErrorSchema", () => {
  it("supports normalized carrier error details", () => {
    const result = structuredCarrierErrorSchema.parse({
      carrierCode: "FEDEX",
      code: "INVALID_POSTAL_CODE",
      message: "Destination postal code is invalid.",
      retryable: false,
      fieldErrors: [
        {
          field: "destination.postalCode",
          message: "Postal code format is invalid."
        }
      ]
    });

    expect(result.carrierCode).toBe("FEDEX");
    expect(result.fieldErrors).toHaveLength(1);
  });
});
