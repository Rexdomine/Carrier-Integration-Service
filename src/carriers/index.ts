import type {
  CarrierCode,
  RateQuote,
  RateRequest,
  StructuredCarrierError
} from "../domain/index.js";
import { createValidationError } from "../errors/index.js";

export interface CarrierAuthContext {
  readonly carrierCode: CarrierCode;
}

export interface CarrierAuthResult {
  readonly headers?: Record<string, string>;
  readonly accessToken?: string;
  readonly expiresAt?: string;
}

export interface CarrierAuthProvider {
  authenticate(context: CarrierAuthContext): Promise<CarrierAuthResult>;
}

export interface CarrierRateProvider {
  readonly carrierCode: CarrierCode;
  readonly authProvider?: CarrierAuthProvider;
  getRates(request: RateRequest): Promise<RateQuote[]>;
}

export interface CarrierRateProviderRegistry {
  register(provider: CarrierRateProvider): void;
  getByCode(carrierCode: CarrierCode): CarrierRateProvider | undefined;
  resolve(carrierCode: CarrierCode): CarrierRateProvider;
  list(): CarrierRateProvider[];
}

export class CarrierProviderRegistry implements CarrierRateProviderRegistry {
  private readonly providersByCode = new Map<CarrierCode, CarrierRateProvider>();

  constructor(providers: CarrierRateProvider[] = []) {
    for (const provider of providers) {
      this.register(provider);
    }
  }

  register(provider: CarrierRateProvider): void {
    if (this.providersByCode.has(provider.carrierCode)) {
      throw createValidationError(`Carrier provider already registered: ${provider.carrierCode}.`, {
        carrierCode: provider.carrierCode
      });
    }

    this.providersByCode.set(provider.carrierCode, provider);
  }

  getByCode(carrierCode: CarrierCode): CarrierRateProvider | undefined {
    return this.providersByCode.get(carrierCode);
  }

  resolve(carrierCode: CarrierCode): CarrierRateProvider {
    const provider = this.getByCode(carrierCode);

    if (!provider) {
      throw createValidationError(`Unsupported carrier code: ${carrierCode}.`, {
        carrierCode
      });
    }

    return provider;
  }

  list(): CarrierRateProvider[] {
    return [...this.providersByCode.values()];
  }
}

export type CarrierOperationResult<TData> =
  | {
      ok: true;
      data: TData;
    }
  | {
      ok: false;
      error: StructuredCarrierError;
    };
