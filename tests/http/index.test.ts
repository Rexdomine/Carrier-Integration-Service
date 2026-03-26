import { describe, expect, it } from "vitest";

import { ApplicationError } from "../../src/errors/index.js";
import { FetchHttpClient } from "../../src/http/index.js";

describe("FetchHttpClient", () => {
  it("supports GET requests with injected fetch for stubbing", async () => {
    const client = new FetchHttpClient(async () => ({
      ok: true,
      status: 200,
      headers: new Headers({
        "content-type": "application/json"
      }),
      async text() {
        return JSON.stringify({ ok: true });
      }
    }));

    const response = await client.get<{ ok: boolean }>("https://carrier.test/rates");

    expect(response.statusCode).toBe(200);
    expect(response.body.ok).toBe(true);
  });

  it("supports POST requests with headers and json body", async () => {
    const calls: Array<{ body?: string; headers?: Record<string, string>; method?: string }> = [];
    const client = new FetchHttpClient(async (_url, init) => {
      calls.push({
        body: init?.body,
        headers: init?.headers,
        method: init?.method
      });

      return {
        ok: true,
        status: 201,
        headers: new Headers(),
        async text() {
          return JSON.stringify({ created: true });
        }
      };
    });

    const response = await client.post<{ created: boolean }>("https://carrier.test/rates", {
      headers: {
        Authorization: "Bearer token"
      },
      body: {
        shipmentId: "shipment_1"
      }
    });

    expect(response.statusCode).toBe(201);
    expect(calls[0]).toEqual({
      method: "POST",
      headers: {
        "content-type": "application/json",
        Authorization: "Bearer token"
      },
      body: JSON.stringify({
        shipmentId: "shipment_1"
      })
    });
  });

  it("throws structured errors for non-2xx responses", async () => {
    const client = new FetchHttpClient(async () => ({
      ok: false,
      status: 503,
      headers: new Headers(),
      async text() {
        return JSON.stringify({ error: "unavailable" });
      }
    }));

    await expect(
      client.get("https://carrier.test/rates", {
        carrier: "UPS"
      })
    ).rejects.toMatchObject({
      code: "UPSTREAM_HTTP_ERROR",
      carrier: "UPS",
      upstreamStatus: 503
    });
  });

  it("throws structured errors for malformed json", async () => {
    const client = new FetchHttpClient(async () => ({
      ok: true,
      status: 200,
      headers: new Headers(),
      async text() {
        return "{invalid-json";
      }
    }));

    await expect(client.get("https://carrier.test/rates")).rejects.toMatchObject({
      code: "MALFORMED_RESPONSE_ERROR",
      upstreamStatus: 200
    });
  });

  it("throws structured timeout errors", async () => {
    const client = new FetchHttpClient(async (_url, init) => {
      init?.signal?.throwIfAborted();

      return await new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("The operation was aborted.", "AbortError"));
        });
      });
    });

    await expect(
      client.get("https://carrier.test/rates", {
        carrier: "UPS",
        timeoutMs: 10
      })
    ).rejects.toBeInstanceOf(ApplicationError);

    await expect(
      client.get("https://carrier.test/rates", {
        carrier: "UPS",
        timeoutMs: 10
      })
    ).rejects.toMatchObject({
      code: "TIMEOUT_ERROR",
      carrier: "UPS"
    });
  });
});
