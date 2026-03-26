# Carrier Integration Service

## Overview

This project is a TypeScript Node.js backend take-home focused on a clean, testable carrier-integration architecture. The current implementation covers a UPS rating flow end to end:

- normalized internal shipping domain models
- UPS OAuth client-credentials authentication
- UPS-specific request/response contracts
- request/response mapping between internal and external models
- a carrier provider abstraction and registry
- a rate shopping service that keeps callers independent of carrier details

The code is structured for extension to additional carriers such as FedEx, USPS, or DHL without changing the service boundary.

## Architecture And Design Decisions

- **Internal normalized domain boundary**: internal models such as `RateRequest` and `RateQuote` are carrier-agnostic. Carrier-specific request/response shapes live behind the provider boundary.
- **Mapper isolation**: UPS mapping logic is isolated in a dedicated mapper so external payload translation is easy to test and replace without affecting the rest of the system.
- **Dependency injection for testability**: the HTTP client, auth client, and carrier providers are injected rather than hardwired. This makes integration-style testing possible without real network calls.
- **Structured errors**: external failures are converted into explicit application errors such as validation, auth, timeout, malformed response, rate limit, and upstream HTTP errors.
- **Extensibility by interface + registry**: the `CarrierRateProvider` interface and `CarrierProviderRegistry` allow new carriers to be added by registration rather than by modifying service logic.

## Why Internal Normalized Models

Internal normalized models prevent UPS response structure from leaking into the application layer. That gives a few advantages:

- service code depends on one stable domain contract instead of multiple carrier payload formats
- new carriers can be introduced without reshaping callers
- validation, business logic, and tests stay simpler because they work against one internal language
- carrier-specific mapping remains isolated at the edge

## How Auth Works

UPS auth uses OAuth 2.0 client credentials.

- `UpsOAuthClient` calls the configured UPS auth endpoint
- the token response is validated with Zod
- the token is cached in memory
- a valid token is reused
- the token is refreshed slightly before expiry to reduce edge-of-expiration failures

This project uses an **in-memory token cache** only. That is appropriate for a take-home and for a single-process service, but would need to evolve for multi-instance deployments.

## Environment Variables

Copy `.env.example` to `.env` and provide real values:

- `NODE_ENV`
- `PORT`
- `UPS_OAUTH_CLIENT_ID`
- `UPS_OAUTH_CLIENT_SECRET`
- `UPS_AUTH_URL`
- `UPS_RATING_URL`
- `UPS_AUTH_TIMEOUT_MS`
- `UPS_RATE_TIMEOUT_MS`

Secrets are never hardcoded in the codebase.

## Running The Project

Install dependencies:

```bash
npm install
```

Run tests:

```bash
npm test
```

Build:

```bash
npm run build
```

Run in watch mode:

```bash
npm run dev
```

## Testing Approach

The project uses Vitest for unit and integration-style tests. Because there are no live UPS credentials in this take-home, the integration tests use **stubbed integration tests because no live credentials** are available.

That still gives strong coverage of:

- OAuth token lifecycle
- request mapping
- response normalization
- structured error translation
- fail-fast runtime validation before external calls

## How To Add A New Carrier

1. Define external request/response contracts for the carrier.
2. Add a carrier-specific auth client if needed.
3. Add mapper functions between internal normalized models and carrier payloads.
4. Implement `CarrierRateProvider`.
5. Register the provider in `CarrierProviderRegistry`.
6. Reuse `RateShoppingService` without changing its public contract.

This is the intended extension path for FedEx, USPS, DHL, or other providers.

## What I Would Improve With More Time

- add a composition root to wire config, HTTP client, auth client, registry, and services explicitly
- add richer logging and correlation IDs around outbound carrier calls
- add retry and backoff policies where appropriate for transient upstream failures
- expand normalized quote metadata, especially delivery estimates and service capabilities
- support distributed/shared token caching for multi-instance deployments
- add contract tests from recorded real UPS responses once credentials and sandbox access are available
- add stricter schema coverage for more UPS request/response branches beyond the subset needed for this take-home
