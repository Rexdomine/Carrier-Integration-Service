import type { RateQuote, RateRequest } from "../../domain/index.js";

import type { UpsRateRequest, UpsRateResponse } from "./contracts.js";

function toUpsAddress(address: RateRequest["origin"]): UpsRateRequest["RateRequest"]["Shipment"]["Shipper"]["Address"] {
  return {
    AddressLine: [address.addressLine1, address.addressLine2].filter(
      (line): line is string => Boolean(line)
    ),
    City: address.city,
    StateProvinceCode: address.stateOrProvinceCode,
    PostalCode: address.postalCode,
    CountryCode: address.countryCode
  };
}

function toUpsWeightUnit(unit: RateRequest["parcel"]["weight"]["unit"]): "KGS" | "LBS" {
  return unit === "kg" ? "KGS" : "LBS";
}

function toUpsDimensionUnit(
  unit: NonNullable<RateRequest["parcel"]["dimensions"]>["unit"]
): "CM" | "IN" {
  return unit === "cm" ? "CM" : "IN";
}

export function mapRateRequestToUpsRateRequest(
  request: RateRequest,
  options?: {
    shipperNumber?: string;
    packagingCode?: string;
  }
): UpsRateRequest {
  // This is the carrier boundary: internal normalized models are translated into UPS-specific payload shape here.
  return {
    RateRequest: {
      Shipment: {
        Shipper: {
          ShipperNumber: options?.shipperNumber,
          Address: toUpsAddress(request.origin)
        },
        ShipTo: {
          Address: toUpsAddress(request.destination)
        },
        Service: request.serviceLevel
          ? {
              Code: request.serviceLevel.code
            }
          : undefined,
        Package: {
          PackagingType: options?.packagingCode
            ? {
                Code: options.packagingCode
              }
            : undefined,
          Dimensions: request.parcel.dimensions
            ? {
                UnitOfMeasurement: {
                  Code: toUpsDimensionUnit(request.parcel.dimensions.unit)
                },
                Length: String(request.parcel.dimensions.length),
                Width: String(request.parcel.dimensions.width),
                Height: String(request.parcel.dimensions.height)
              }
            : undefined,
          PackageWeight: {
            UnitOfMeasurement: {
              Code: toUpsWeightUnit(request.parcel.weight.unit)
            },
            Weight: String(request.parcel.weight.value)
          }
        }
      }
    }
  };
}

export function mapUpsRateResponseToRateQuotes(response: UpsRateResponse): RateQuote[] {
  const ratedShipments = Array.isArray(response.RateResponse.RatedShipment)
    ? response.RateResponse.RatedShipment
    : [response.RateResponse.RatedShipment];

  // UPS response fields stop here; callers only receive normalized internal quotes.
  return ratedShipments.map((shipment) => ({
    carrierCode: "UPS",
    serviceLevel: {
      code: shipment.Service.Code,
      name: shipment.Service.Description
    },
    totalCharge: {
      amount: shipment.RatedShipmentTotalCharges.MonetaryValue,
      currency: shipment.RatedShipmentTotalCharges.CurrencyCode
    },
    transitDays: shipment.GuaranteedDelivery?.BusinessDaysInTransit
      ? Number.parseInt(shipment.GuaranteedDelivery.BusinessDaysInTransit, 10)
      : undefined
  }));
}
