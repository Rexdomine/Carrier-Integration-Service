import { ZodError } from "zod";

import type { AppConfig } from "../../config/env.js";
import {
  rateQuoteSchema,
  rateRequestSchema,
  type RateQuote,
  type RateRequest
} from "../../domain/index.js";
import {
  ApplicationError,
  createAuthError,
  createMalformedResponseError,
  createRateLimitError,
  createUnknownError,
  createUpstreamHttpError,
  createValidationError
} from "../../errors/index.js";
import type { HttpClient } from "../../http/index.js";
import type { CarrierAuthProvider, CarrierRateProvider } from "../index.js";
import { upsErrorResponseSchema, upsRateResponseSchema } from "./contracts.js";
import { mapRateRequestToUpsRateRequest, mapUpsRateResponseToRateQuotes } from "./mapper.js";

export interface UpsCarrierRateProviderOptions {
  shipperNumber?: string;
  packagingCode?: string;
}

export class UpsCarrierRateProvider implements CarrierRateProvider {
  readonly carrierCode = "UPS";

  constructor(
    private readonly httpClient: HttpClient,
    readonly authProvider: CarrierAuthProvider,
    private readonly upsConfig: AppConfig["ups"],
    private readonly options: UpsCarrierRateProviderOptions = {}
  ) {}

  async getRates(request: RateRequest): Promise<RateQuote[]> {
    const validatedRequest = this.validateRequest(request);

    try {
      const auth = await this.authProvider.authenticate({
        carrierCode: this.carrierCode
      });

      if (!auth.accessToken) {
        throw createAuthError("UPS authentication did not return an access token.", {
          carrier: this.carrierCode
        });
      }

      const upsRequest = mapRateRequestToUpsRateRequest(validatedRequest, {
        shipperNumber: this.options.shipperNumber,
        packagingCode: this.options.packagingCode ?? validatedRequest.parcel.packagingType
      });

      const response = await this.httpClient.post<unknown>(this.upsConfig.ratingUrl, {
        carrier: this.carrierCode,
        timeoutMs: this.upsConfig.timeouts.rateMs,
        headers: {
          Authorization: `Bearer ${auth.accessToken}`
        },
        body: upsRequest
      });

      const upsRateResponse = this.validateUpsResponse(response.body);
      const normalizedQuotes = mapUpsRateResponseToRateQuotes(upsRateResponse);

      return normalizedQuotes.map((quote) => rateQuoteSchema.parse(quote));
    } catch (error) {
      throw this.toApplicationError(error);
    }
  }

  private validateRequest(request: RateRequest): RateRequest {
    try {
      return rateRequestSchema.parse(request);
    } catch (error) {
      if (error instanceof ZodError) {
        throw createValidationError("Invalid rate request.", {
          carrier: this.carrierCode,
          issues: error.issues
        });
      }

      throw error;
    }
  }

  private validateUpsResponse(body: unknown) {
    try {
      return upsRateResponseSchema.parse(body);
    } catch (error) {
      if (error instanceof ZodError) {
        throw createMalformedResponseError("UPS rating response is invalid.", {
          carrier: this.carrierCode,
          details: {
            issues: error.issues,
            body
          }
        });
      }

      throw error;
    }
  }

  private toApplicationError(error: unknown): ApplicationError {
    if (error instanceof ApplicationError) {
      if (error.code === "AUTH_ERROR") {
        return error;
      }

      if (error.code === "UPSTREAM_HTTP_ERROR") {
        // Convert generic transport failures into carrier-aware application errors with UPS details when available.
        return this.mapUpsHttpError(error);
      }

      if (error.code === "UNKNOWN_ERROR") {
        return createUnknownError("UPS rating request failed unexpectedly.", {
          carrier: this.carrierCode,
          upstreamStatus: error.upstreamStatus,
          details: error.details
        });
      }

      return new ApplicationError({
        ...error.toJSON(),
        carrier: error.carrier ?? this.carrierCode
      });
    }

    return createUnknownError("UPS rating request failed unexpectedly.", {
      carrier: this.carrierCode,
      details: {
        cause: error instanceof Error ? error.message : String(error)
      }
    });
  }

  private mapUpsHttpError(error: ApplicationError): ApplicationError {
    const upsError = this.extractUpsError(error.details?.responseBody);
    const message = upsError?.message ?? "UPS rating request failed.";
    const sharedOptions = {
      carrier: this.carrierCode,
      upstreamStatus: error.upstreamStatus,
      details: {
        ...error.details,
        upsErrorCode: upsError?.code
      }
    };

    if (error.upstreamStatus === 401 || error.upstreamStatus === 403) {
      return createAuthError(message, sharedOptions);
    }

    if (error.upstreamStatus === 429) {
      return createRateLimitError(message, sharedOptions);
    }

    return createUpstreamHttpError(message, sharedOptions);
  }

  private extractUpsError(responseBody: unknown): { code: string; message: string } | undefined {
    if (typeof responseBody !== "string" || !responseBody) {
      return undefined;
    }

    try {
      const parsed = JSON.parse(responseBody);
      const result = upsErrorResponseSchema.safeParse(parsed);

      if (!result.success) {
        return undefined;
      }

      return result.data.response.errors[0];
    } catch {
      return undefined;
    }
  }
}
