import { describe, expect, it } from "vitest";

import { ApplicationError, createUpstreamHttpError } from "../../../src/errors/index.js";
import { UpsOAuthClient } from "../../../src/carriers/ups/index.js";
import { StubHttpClient, createUpsConfig } from "./test-support.js";

describe("UpsOAuthClient", () => {
  it("acquires and caches a valid token", async () => {
    const httpClient = new StubHttpClient(async () => ({
      statusCode: 200,
      headers: {},
      body: {
        access_token: "token-1",
        token_type: "Bearer",
        expires_in: 300
      }
    }));
    const client = new UpsOAuthClient(httpClient, createUpsConfig(), () => 1_000);

    const firstToken = await client.getAccessToken();
    const secondToken = await client.getAccessToken();

    expect(firstToken).toBe("token-1");
    expect(secondToken).toBe("token-1");
    expect(httpClient.postCalls).toHaveLength(1);
    expect(
      (client as unknown as { cachedToken?: { accessToken: string; expiresAt: string } }).cachedToken
    ).toMatchObject({
      accessToken: "token-1",
      expiresAt: new Date(301_000).toISOString()
    });
    expect(httpClient.postCalls[0]?.options).toMatchObject({
      carrier: "UPS",
      timeoutMs: 1500,
      headers: {
        "content-type": "application/x-www-form-urlencoded"
      },
      body: "grant_type=client_credentials"
    });
  });

  it("refreshes the token shortly before expiry", async () => {
    let now = 1_000;
    let callCount = 0;
    const httpClient = new StubHttpClient(async () => {
      callCount += 1;

      return {
        statusCode: 200,
        headers: {},
        body: {
          access_token: `token-${callCount}`,
          token_type: "Bearer",
          expires_in: 10
        }
      };
    });
    const client = new UpsOAuthClient(httpClient, createUpsConfig(), () => now);

    const firstToken = await client.getAccessToken();
    now = 9_999;
    const reusedToken = await client.getAccessToken();
    now = 10_000;
    const refreshedToken = await client.getAccessToken();

    expect(firstToken).toBe("token-1");
    expect(reusedToken).toBe("token-1");
    expect(refreshedToken).toBe("token-2");
    expect(httpClient.postCalls).toHaveLength(2);
  });

  it("maps malformed token responses to structured auth errors", async () => {
    const httpClient = new StubHttpClient(async () => ({
      statusCode: 200,
      headers: {},
      body: {
        token_type: "Bearer",
        expires_in: 300
      }
    }));
    const client = new UpsOAuthClient(httpClient, createUpsConfig());

    await expect(client.getAccessToken()).rejects.toMatchObject({
      code: "AUTH_ERROR",
      carrier: "UPS",
      details: {
        causeCode: "MALFORMED_RESPONSE_ERROR"
      }
    });
  });

  it("maps upstream failures to structured auth errors", async () => {
    const httpClient = new StubHttpClient(async () => {
      throw createUpstreamHttpError("Unauthorized", {
        carrier: "UPS",
        upstreamStatus: 401
      });
    });
    const client = new UpsOAuthClient(httpClient, createUpsConfig());

    await expect(client.getAccessToken()).rejects.toMatchObject({
      code: "AUTH_ERROR",
      carrier: "UPS",
      upstreamStatus: 401,
      details: {
        causeCode: "UPSTREAM_HTTP_ERROR"
      }
    });
  });

  it("implements CarrierAuthProvider authenticate()", async () => {
    const httpClient = new StubHttpClient(async () => ({
      statusCode: 200,
      headers: {},
      body: {
        access_token: "token-1",
        token_type: "Bearer",
        expires_in: 300
      }
    }));
    const client = new UpsOAuthClient(httpClient, createUpsConfig(), () => 1_000);

    const result = await client.authenticate({
      carrierCode: "UPS"
    });

    expect(result.accessToken).toBe("token-1");
    expect(result.headers).toEqual({
      Authorization: "Bearer token-1"
    });
    expect(result.expiresAt).toBe(new Date(301_000).toISOString());
  });
});
