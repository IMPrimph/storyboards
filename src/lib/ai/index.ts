import { FakeProvider } from "./fake";
import { RealProvider } from "./real";
import type { AiProvider } from "./types";

export type { AiProvider } from "./types";

/**
 * Returns the configured AI provider.
 * AI_PROVIDER=real → OpenAI (text) + Gemini (image).
 * Anything else (default) → the deterministic FakeProvider (no API calls).
 */
export function getProvider(): AiProvider {
  return process.env.AI_PROVIDER === "real"
    ? new RealProvider()
    : new FakeProvider();
}
