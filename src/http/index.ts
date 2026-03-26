import {
  ApplicationError,
  createMalformedResponseError,
  createTimeoutError,
  createUnknownError,
  createUpstreamHttpError
} from "../errors/index.js";
import type { CarrierCode } from "../domain/index.js";

export interface HttpRequestOptions {
  headers?: Record<string, string>;
  timeoutMs?: number;
  body?: unknown;
  carrier?: CarrierCode;
}

export interface HttpResponse<TBody = unknown> {
  statusCode: number;
  headers: Record<string, string>;
  body: TBody;
}

export type FetchLike = (
  input: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  }
) => Promise<{
  ok: boolean;
  status: number;
  headers: {
    entries(): IterableIterator<[string, string]>;
  };
  text(): Promise<string>;
}>;

export interface HttpClient {
  get<TResponse = unknown>(url: string, options?: HttpRequestOptions): Promise<HttpResponse<TResponse>>;
  post<TResponse = unknown>(
    url: string,
    options?: HttpRequestOptions
  ): Promise<HttpResponse<TResponse>>;
}

export class FetchHttpClient implements HttpClient {
  constructor(private readonly fetchImpl: FetchLike = fetch as FetchLike) {}

  async get<TResponse = unknown>(
    url: string,
    options: HttpRequestOptions = {}
  ): Promise<HttpResponse<TResponse>> {
    return this.request<TResponse>("GET", url, options);
  }

  async post<TResponse = unknown>(
    url: string,
    options: HttpRequestOptions = {}
  ): Promise<HttpResponse<TResponse>> {
    return this.request<TResponse>("POST", url, options);
  }

  private async request<TResponse>(
    method: "GET" | "POST",
    url: string,
    options: HttpRequestOptions
  ): Promise<HttpResponse<TResponse>> {
    const controller = new AbortController();
    const timeoutId = options.timeoutMs
      ? setTimeout(() => controller.abort(), options.timeoutMs)
      : undefined;

    try {
      const response = await this.fetchImpl(url, {
        method,
        headers: this.buildHeaders(options.headers, options.body),
        body: this.serializeBody(method, options.body),
        signal: controller.signal
      });

      const responseText = await response.text();
      const headers = Object.fromEntries(response.headers.entries());

      if (!response.ok) {
        throw createUpstreamHttpError("Carrier API request failed.", {
          carrier: options.carrier,
          upstreamStatus: response.status,
          details: {
            method,
            url,
            responseBody: responseText || undefined
          }
        });
      }

      return {
        statusCode: response.status,
        headers,
        body: this.parseJsonBody<TResponse>(responseText, options.carrier, response.status, url)
      };
    } catch (error) {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }

      if (error instanceof ApplicationError) {
        throw error;
      }

      if (this.isAbortError(error)) {
        throw createTimeoutError("Carrier API request timed out.", {
          carrier: options.carrier,
          details: {
            method,
            url,
            timeoutMs: options.timeoutMs
          }
        });
      }

      throw createUnknownError("Carrier API request failed unexpectedly.", {
        carrier: options.carrier,
        details: {
          method,
          url,
          cause: error instanceof Error ? error.message : String(error)
        }
      });
    } finally {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    }
  }

  private buildHeaders(
    headers: Record<string, string> | undefined,
    body: unknown
  ): Record<string, string> | undefined {
    if (!headers && body === undefined) {
      return undefined;
    }

    return {
      ...(body !== undefined && typeof body !== "string"
        ? { "content-type": "application/json" }
        : {}),
      ...headers
    };
  }

  private serializeBody(method: "GET" | "POST", body: unknown): string | undefined {
    if (method === "GET" || body === undefined) {
      return undefined;
    }

    if (typeof body === "string") {
      return body;
    }

    return JSON.stringify(body);
  }

  private parseJsonBody<TResponse>(
    responseText: string,
    carrier: CarrierCode | undefined,
    upstreamStatus: number,
    url: string
  ): TResponse {
    if (!responseText) {
      return undefined as TResponse;
    }

    try {
      return JSON.parse(responseText) as TResponse;
    } catch {
      throw createMalformedResponseError("Carrier API returned malformed JSON.", {
        carrier,
        upstreamStatus,
        details: {
          url,
          responseBody: responseText
        }
      });
    }
  }

  private isAbortError(error: unknown): boolean {
    return error instanceof Error && error.name === "AbortError";
  }
}
