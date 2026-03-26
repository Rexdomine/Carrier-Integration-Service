import type { AppConfig } from "../../config/env.js";
import {
  ApplicationError,
  createAuthError,
  createMalformedResponseError
} from "../../errors/index.js";
import type { HttpClient } from "../../http/index.js";
import type { CarrierAuthContext, CarrierAuthProvider, CarrierAuthResult } from "../index.js";
import { upsOAuthResponseSchema, type UpsOAuthResponse } from "./contracts.js";

interface CachedToken {
  accessToken: string;
  expiresAt: string;
  expiresAtMs: number;
  refreshAtMs: number;
}

export class UpsOAuthClient implements CarrierAuthProvider {
  private cachedToken?: CachedToken;

  constructor(
    private readonly httpClient: HttpClient,
    private readonly upsConfig: AppConfig["ups"],
    private readonly now: () => number = Date.now
  ) {}

  async authenticate(_context: CarrierAuthContext): Promise<CarrierAuthResult> {
    const accessToken = await this.getAccessToken();

    return {
      accessToken,
      headers: {
        Authorization: `Bearer ${accessToken}`
      },
      expiresAt: this.cachedToken?.expiresAt
    };
  }

  async getAccessToken(): Promise<string> {
    if (this.hasValidToken()) {
      return this.cachedToken!.accessToken;
    }

    try {
      const response = await this.httpClient.post<unknown>(this.upsConfig.authUrl, {
        carrier: "UPS",
        timeoutMs: this.upsConfig.timeouts.authMs,
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          Authorization: this.buildBasicAuthHeader()
        },
        body: new URLSearchParams({
          grant_type: "client_credentials"
        }).toString()
      });

      const token = this.parseTokenResponse(response.body);
      const expiresInMs = token.expires_in * 1000;
      const expiresAtMs = this.now() + expiresInMs;
      this.cachedToken = {
        accessToken: token.access_token,
        expiresAt: new Date(expiresAtMs).toISOString(),
        expiresAtMs,
        refreshAtMs: this.calculateRefreshAtMs(expiresAtMs, expiresInMs)
      };

      return token.access_token;
    } catch (error) {
      if (error instanceof ApplicationError && error.code === "AUTH_ERROR") {
        throw error;
      }

      if (error instanceof ApplicationError) {
        throw createAuthError("UPS authentication request failed.", {
          carrier: "UPS",
          upstreamStatus: error.upstreamStatus,
          details: {
            causeCode: error.code,
            ...error.details
          }
        });
      }

      throw createAuthError("UPS authentication request failed.", {
        carrier: "UPS",
        details: {
          cause: error instanceof Error ? error.message : String(error)
        }
      });
    }
  }

  private parseTokenResponse(body: unknown): UpsOAuthResponse {
    try {
      return upsOAuthResponseSchema.parse(body);
    } catch {
      throw createMalformedResponseError("UPS authentication response is invalid.", {
        carrier: "UPS",
        details: {
          body
        }
      });
    }
  }

  private hasValidToken(): boolean {
    if (!this.cachedToken) {
      return false;
    }

    // Refresh slightly before hard expiry so downstream rating calls do not race the token deadline.
    return this.cachedToken.refreshAtMs > this.now();
  }

  private calculateRefreshAtMs(expiresAtMs: number, expiresInMs: number): number {
    const desiredBufferMs = Math.min(30_000, Math.max(1_000, Math.floor(expiresInMs * 0.1)));
    const refreshBufferMs = Math.min(desiredBufferMs, Math.max(0, expiresInMs - 1));

    return expiresAtMs - refreshBufferMs;
  }

  private buildBasicAuthHeader(): string {
    const credentials = `${this.upsConfig.oauthClientId}:${this.upsConfig.oauthClientSecret}`;
    const encodedCredentials = Buffer.from(credentials, "utf8").toString("base64");

    return `Basic ${encodedCredentials}`;
  }
}
