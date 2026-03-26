import { describe, expect, it } from "vitest";

import {
  upsErrorResponseSchema,
  upsOAuthResponseSchema,
  upsRateResponseSchema
} from "../../../src/carriers/ups/index.js";
import { readUpsJsonFixture } from "./test-support.js";

describe("UPS JSON fixtures", () => {
  it("includes a valid OAuth success fixture", () => {
    const fixture = readUpsJsonFixture("oauth-success.json");

    expect(() => upsOAuthResponseSchema.parse(fixture)).not.toThrow();
  });

  it("includes a valid rating success fixture", () => {
    const fixture = readUpsJsonFixture("rating-success.json");

    expect(() => upsRateResponseSchema.parse(fixture)).not.toThrow();
  });

  it("includes valid UPS error fixtures for 400 and 500 responses", () => {
    const rating400 = readUpsJsonFixture("rating-400.json");
    const rating500 = readUpsJsonFixture("rating-500.json");

    expect(() => upsErrorResponseSchema.parse(rating400)).not.toThrow();
    expect(() => upsErrorResponseSchema.parse(rating500)).not.toThrow();
  });

  it("includes a malformed fixture that fails UPS response validation", () => {
    const fixture = readUpsJsonFixture("malformed.json");

    expect(() => upsRateResponseSchema.parse(fixture)).toThrow();
    expect(() => upsErrorResponseSchema.parse(fixture)).toThrow();
  });
});
