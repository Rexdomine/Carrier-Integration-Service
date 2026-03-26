import { config } from "./config/env.js";

function bootstrap(): void {
  console.log(`Carrier Integration Service initialized in ${config.app.nodeEnv} mode`);
}

bootstrap();
