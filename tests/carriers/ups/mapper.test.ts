import { describe, expect, it } from "vitest";

import {
  mapRateRequestToUpsRateRequest,
  mapUpsRateResponseToRateQuotes
} from "../../../src/carriers/ups/index.js";

describe("mapRateRequestToUpsRateRequest", () => {
  it("accepts internal models and produces a UPS request payload", () => {
    const result = mapRateRequestToUpsRateRequest(
      {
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
          },
          dimensions: {
            length: 30,
            width: 20,
            height: 10,
            unit: "cm"
          }
        },
        serviceLevel: {
          code: "03",
          name: "Ground"
        }
      },
      {
        shipperNumber: "ABC123",
        packagingCode: "02"
      }
    );

    expect(result.RateRequest.Shipment.Shipper.Address.CountryCode).toBe("NG");
    expect(result.RateRequest.Shipment.Package.PackageWeight.UnitOfMeasurement.Code).toBe("KGS");
    expect(result.RateRequest.Shipment.Service?.Code).toBe("03");
  });
});

describe("mapUpsRateResponseToRateQuotes", () => {
  it("returns normalized quotes without leaking UPS response fields", () => {
    const result = mapUpsRateResponseToRateQuotes({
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
      }
    ]);
    expect("RatedShipmentTotalCharges" in result[0]!).toBe(false);
    expect("Service" in result[0]!).toBe(false);
  });
});
