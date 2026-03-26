import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  UPS_OAUTH_CLIENT_ID: z.string().trim().min(1),
  UPS_OAUTH_CLIENT_SECRET: z.string().trim().min(1),
  UPS_AUTH_URL: z.string().trim().url(),
  UPS_RATING_URL: z.string().trim().url(),
  UPS_AUTH_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  UPS_RATE_TIMEOUT_MS: z.coerce.number().int().positive().default(10000)
});

export type AppEnv = z.infer<typeof envSchema>;

export interface AppConfig {
  app: {
    nodeEnv: AppEnv["NODE_ENV"];
    port: number;
  };
  ups: {
    oauthClientId: string;
    oauthClientSecret: string;
    authUrl: string;
    ratingUrl: string;
    timeouts: {
      authMs: number;
      rateMs: number;
    };
  };
}

export function parseConfig(input: Record<string, string | undefined>): AppConfig {
  const env = envSchema.parse(input);

  return {
    app: {
      nodeEnv: env.NODE_ENV,
      port: env.PORT
    },
    ups: {
      oauthClientId: env.UPS_OAUTH_CLIENT_ID,
      oauthClientSecret: env.UPS_OAUTH_CLIENT_SECRET,
      authUrl: env.UPS_AUTH_URL,
      ratingUrl: env.UPS_RATING_URL,
      timeouts: {
        authMs: env.UPS_AUTH_TIMEOUT_MS,
        rateMs: env.UPS_RATE_TIMEOUT_MS
      }
    }
  };
}

let cachedConfig: AppConfig | undefined;

export function getConfig(): AppConfig {
  if (!cachedConfig) {
    cachedConfig = parseConfig(process.env);
  }

  return cachedConfig;
}

export const config: AppConfig = new Proxy({} as AppConfig, {
  get(_target, property, receiver) {
    return Reflect.get(getConfig(), property, receiver);
  }
});
