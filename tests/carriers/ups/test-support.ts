import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { AppConfig } from "../../../src/config/env.js";
import type { RateRequest } from "../../../src/domain/index.js";
import type { HttpClient, HttpResponse } from "../../../src/http/index.js";

export class StubHttpClient implements HttpClient {
  readonly postCalls: Array<{ url: string; options?: Record<string, unknown> }> = [];

  constructor(
    private readonly postHandler: (
      url: string,
      options?: Record<string, unknown>
    ) => Promise<HttpResponse<unknown>>
  ) {}

  async get<TResponse = unknown>(): Promise<HttpResponse<TResponse>> {
    throw new Error("GET not implemented in test stub.");
  }

  async post<TResponse = unknown>(
    url: string,
    options?: Record<string, unknown>
  ): Promise<HttpResponse<TResponse>> {
    this.postCalls.push({ url, options });
    return (await this.postHandler(url, options)) as HttpResponse<TResponse>;
  }
}

export class StubAuthProvider {
  readonly calls: Array<{ carrierCode: string }> = [];

  constructor(
    private readonly tokenFactory: () => Promise<{
      accessToken?: string;
      headers?: Record<string, string>;
      expiresAt?: string;
    }>
  ) {}

  async authenticate(context: { carrierCode: string }) {
    this.calls.push(context);
    return this.tokenFactory();
  }
}

export function createUpsConfig(overrides?: Partial<AppConfig["ups"]>): AppConfig["ups"] {
  return {
    oauthClientId: "client-id",
    oauthClientSecret: "client-secret",
    authUrl: "https://wwwcie.ups.com/security/v1/oauth/token",
    ratingUrl: "https://wwwcie.ups.com/api/rating/v2409/Shop",
    timeouts: {
      authMs: 1500,
      rateMs: 2500
    },
    ...overrides
  };
}

export function createRateRequest(): RateRequest {
  return {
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
  };
}

const upsFixturesDir = join(process.cwd(), "tests/fixtures/ups");

export function readUpsFixtureText(name: string): string {
  return readFileSync(join(upsFixturesDir, name), "utf8");
}

export function readUpsJsonFixture(name: string): unknown {
  return JSON.parse(readUpsFixtureText(name));
}
