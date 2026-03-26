import { z } from "zod";

const upsCodeSchema = z.string().trim().min(1).max(32);
const upsTextSchema = z.string().trim().min(1).max(256);
const upsMonetaryValueSchema = z.string().trim().regex(/^\d+(?:\.\d+)?$/);

export const upsOAuthResponseSchema = z.object({
  access_token: z.string().trim().min(1),
  token_type: z.string().trim().min(1),
  expires_in: z.coerce.number().int().positive(),
  scope: z.string().trim().min(1).optional()
});

export type UpsOAuthResponse = z.infer<typeof upsOAuthResponseSchema>;

const upsAddressSchema = z.object({
  AddressLine: z.array(z.string().trim().min(1)).min(1).max(3),
  City: z.string().trim().min(1),
  StateProvinceCode: z.string().trim().min(1).optional(),
  PostalCode: z.string().trim().min(1),
  CountryCode: z.string().trim().length(2)
});

const upsUnitOfMeasurementSchema = z.object({
  Code: upsCodeSchema
});

export const upsRateRequestSchema = z.object({
  RateRequest: z.object({
    Request: z
      .object({
        TransactionReference: z
          .object({
            CustomerContext: z.string().trim().min(1).optional(),
            TransactionIdentifier: z.string().trim().min(1).optional()
          })
          .optional()
      })
      .optional(),
    Shipment: z.object({
      Shipper: z.object({
        Name: z.string().trim().min(1).optional(),
        ShipperNumber: z.string().trim().min(1).optional(),
        Address: upsAddressSchema
      }),
      ShipTo: z.object({
        Name: z.string().trim().min(1).optional(),
        Address: upsAddressSchema
      }),
      Service: z
        .object({
          Code: upsCodeSchema
        })
        .optional(),
      Package: z.object({
        PackagingType: z
          .object({
            Code: upsCodeSchema
          })
          .optional(),
        Dimensions: z
          .object({
            UnitOfMeasurement: upsUnitOfMeasurementSchema,
            Length: z.string().trim().min(1),
            Width: z.string().trim().min(1),
            Height: z.string().trim().min(1)
          })
          .optional(),
        PackageWeight: z.object({
          UnitOfMeasurement: upsUnitOfMeasurementSchema,
          Weight: z.string().trim().min(1)
        })
      })
    })
  })
});

export type UpsRateRequest = z.infer<typeof upsRateRequestSchema>;

const upsRatedShipmentSchema = z.object({
  Service: z.object({
    Code: upsCodeSchema,
    Description: upsTextSchema.optional()
  }),
  RatedShipmentTotalCharges: z.object({
    CurrencyCode: z.string().trim().length(3),
    MonetaryValue: upsMonetaryValueSchema
  }),
  GuaranteedDelivery: z
    .object({
      BusinessDaysInTransit: z.string().trim().min(1).optional(),
      DeliveryByTime: z.string().trim().min(1).optional()
    })
    .optional()
});

export const upsRateResponseSchema = z.object({
  RateResponse: z.object({
    Response: z
      .object({
        ResponseStatus: z
          .object({
            Code: upsCodeSchema,
            Description: upsTextSchema.optional()
          })
          .optional()
      })
      .optional(),
    RatedShipment: z.union([upsRatedShipmentSchema, z.array(upsRatedShipmentSchema).min(1)])
  })
});

export type UpsRateResponse = z.infer<typeof upsRateResponseSchema>;

const upsErrorItemSchema = z.object({
  code: upsCodeSchema,
  message: upsTextSchema
});

export const upsErrorResponseSchema = z.object({
  response: z.object({
    errors: z.array(upsErrorItemSchema).min(1)
  })
});

export type UpsErrorResponse = z.infer<typeof upsErrorResponseSchema>;
