import { z } from "zod";

const decimalAmountRegex = /^-?\d+(?:\.\d+)?$/;
const isoCountryCodeRegex = /^[A-Z]{2}$/;
const isoCurrencyCodeRegex = /^[A-Z]{3}$/;
const internalCodeRegex = /^[A-Z0-9_]+$/;

export const carrierCodeSchema = z
  .string()
  .trim()
  .min(2)
  .max(32)
  .regex(internalCodeRegex, "Carrier code must use uppercase letters, numbers, or underscores.");

export type CarrierCode = z.infer<typeof carrierCodeSchema>;

export const serviceLevelSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(internalCodeRegex, "Service level code must use uppercase letters, numbers, or underscores."),
  name: z.string().trim().min(1).max(120).optional()
});

export type ServiceLevel = z.infer<typeof serviceLevelSchema>;

export const moneySchema = z.object({
  amount: z
    .string()
    .regex(decimalAmountRegex, "Amount must be a valid decimal string."),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(isoCurrencyCodeRegex, "Currency must be a 3-letter ISO 4217 code.")
});

export type Money = z.infer<typeof moneySchema>;

export const addressSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  companyName: z.string().trim().min(1).max(120).optional(),
  addressLine1: z.string().trim().min(1).max(120),
  addressLine2: z.string().trim().min(1).max(120).optional(),
  city: z.string().trim().min(1).max(80),
  stateOrProvinceCode: z.string().trim().min(1).max(32).optional(),
  postalCode: z.string().trim().min(1).max(20),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(isoCountryCodeRegex, "Country code must be a 2-letter ISO 3166-1 alpha-2 code."),
  phoneNumber: z.string().trim().min(1).max(30).optional(),
  email: z.string().trim().email().optional(),
  residential: z.boolean().optional()
});

export type Address = z.infer<typeof addressSchema>;

const weightSchema = z.object({
  value: z.number().positive(),
  unit: z.enum(["kg", "lb"])
});

const dimensionsSchema = z.object({
  length: z.number().positive(),
  width: z.number().positive(),
  height: z.number().positive(),
  unit: z.enum(["cm", "in"])
});

export const parcelSchema = z.object({
  packagingType: z.string().trim().min(1).max(64).optional(),
  weight: weightSchema,
  dimensions: dimensionsSchema.optional(),
  declaredValue: moneySchema.optional()
});

export type Parcel = z.infer<typeof parcelSchema>;

export const rateRequestSchema = z.object({
  origin: addressSchema,
  destination: addressSchema,
  parcel: parcelSchema,
  serviceLevel: serviceLevelSchema.optional()
});

export type RateRequest = z.infer<typeof rateRequestSchema>;

export const rateQuoteSchema = z.object({
  carrierCode: carrierCodeSchema,
  serviceLevel: serviceLevelSchema.optional(),
  totalCharge: moneySchema,
  transitDays: z.number().int().positive().optional(),
  deliveryEstimate: z.string().datetime().optional(),
  quoteReference: z.string().trim().min(1).max(128).optional()
});

export type RateQuote = z.infer<typeof rateQuoteSchema>;

export const carrierFieldErrorSchema = z.object({
  field: z.string().trim().min(1).max(120),
  message: z.string().trim().min(1).max(500),
  code: z.string().trim().min(1).max(64).optional()
});

export type CarrierFieldError = z.infer<typeof carrierFieldErrorSchema>;

export const structuredCarrierErrorSchema = z.object({
  carrierCode: carrierCodeSchema,
  code: z.string().trim().min(1).max(64),
  message: z.string().trim().min(1).max(500),
  retryable: z.boolean().default(false),
  details: z.record(z.string(), z.unknown()).optional(),
  fieldErrors: z.array(carrierFieldErrorSchema).min(1).optional()
});

export type StructuredCarrierError = z.infer<typeof structuredCarrierErrorSchema>;
