import type {
  CarrierCode,
  RateQuote,
  RateRequest
} from "../domain/index.js";
import type { CarrierRateProviderRegistry } from "../carriers/index.js";

export class RateShoppingService {
  constructor(private readonly registry: CarrierRateProviderRegistry) {}

  async getRates(carrierCode: CarrierCode, request: RateRequest): Promise<RateQuote[]> {
    const provider = this.registry.resolve(carrierCode);
    return provider.getRates(request);
  }
}
