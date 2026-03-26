import type { CarrierCode } from "../domain/index.js";

export type ApplicationErrorCode =
  | "VALIDATION_ERROR"
  | "AUTH_ERROR"
  | "RATE_LIMIT_ERROR"
  | "UPSTREAM_HTTP_ERROR"
  | "TIMEOUT_ERROR"
  | "MALFORMED_RESPONSE_ERROR"
  | "UNKNOWN_ERROR";

export interface ApplicationErrorShape {
  code: ApplicationErrorCode;
  message: string;
  carrier?: CarrierCode;
  upstreamStatus?: number;
  details?: Record<string, unknown>;
}

export class ApplicationError extends Error implements ApplicationErrorShape {
  readonly code: ApplicationErrorCode;
  readonly carrier?: CarrierCode;
  readonly upstreamStatus?: number;
  readonly details?: Record<string, unknown>;

  constructor(input: ApplicationErrorShape) {
    super(input.message);
    this.name = "ApplicationError";
    this.code = input.code;
    this.carrier = input.carrier;
    this.upstreamStatus = input.upstreamStatus;
    this.details = input.details;
  }

  toJSON(): ApplicationErrorShape {
    return {
      code: this.code,
      message: this.message,
      carrier: this.carrier,
      upstreamStatus: this.upstreamStatus,
      details: this.details
    };
  }
}

export function createValidationError(
  message: string,
  details?: Record<string, unknown>
): ApplicationError {
  return new ApplicationError({
    code: "VALIDATION_ERROR",
    message,
    details
  });
}

export function createAuthError(
  message: string,
  options?: Pick<ApplicationErrorShape, "carrier" | "upstreamStatus" | "details">
): ApplicationError {
  return new ApplicationError({
    code: "AUTH_ERROR",
    message,
    ...options
  });
}

export function createRateLimitError(
  message: string,
  options?: Pick<ApplicationErrorShape, "carrier" | "upstreamStatus" | "details">
): ApplicationError {
  return new ApplicationError({
    code: "RATE_LIMIT_ERROR",
    message,
    ...options
  });
}

export function createUpstreamHttpError(
  message: string,
  options?: Pick<ApplicationErrorShape, "carrier" | "upstreamStatus" | "details">
): ApplicationError {
  return new ApplicationError({
    code: "UPSTREAM_HTTP_ERROR",
    message,
    ...options
  });
}

export function createTimeoutError(
  message: string,
  options?: Pick<ApplicationErrorShape, "carrier" | "details">
): ApplicationError {
  return new ApplicationError({
    code: "TIMEOUT_ERROR",
    message,
    ...options
  });
}

export function createMalformedResponseError(
  message: string,
  options?: Pick<ApplicationErrorShape, "carrier" | "upstreamStatus" | "details">
): ApplicationError {
  return new ApplicationError({
    code: "MALFORMED_RESPONSE_ERROR",
    message,
    ...options
  });
}

export function createUnknownError(
  message = "An unexpected carrier integration error occurred.",
  options?: Pick<ApplicationErrorShape, "carrier" | "upstreamStatus" | "details">
): ApplicationError {
  return new ApplicationError({
    code: "UNKNOWN_ERROR",
    message,
    ...options
  });
}
