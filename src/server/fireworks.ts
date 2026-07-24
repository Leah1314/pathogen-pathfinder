// Fireworks configuration.
//
// SERVER ONLY. FIREWORKS_API_KEY is read here and must never reach the client
// bundle. Nothing in this file may be imported from a component — client code
// reaches it through the server functions in src/lib/server-fns.ts, which
// import it dynamically inside their handlers.

const DEFAULT_MODEL = "accounts/fireworks/models/deepseek-v4-pro";

/** Fireworks speaks the OpenAI wire format, so the AI SDK reaches it unchanged. */
export const FIREWORKS_BASE_URL = "https://api.fireworks.ai/inference/v1";

export function fireworksModel(): string {
  return process.env.FIREWORKS_MODEL?.trim() || DEFAULT_MODEL;
}

export function fireworksApiKey(): string {
  return process.env.FIREWORKS_API_KEY?.trim() ?? "";
}

/**
 * A placeholder counts as unconfigured. Otherwise the app looks configured and
 * fails at the first token, which is much harder to diagnose than a missing key.
 */
export function fireworksConfigured(): boolean {
  const key = fireworksApiKey();
  return key.length > 0 && !key.includes("REPLACE_WITH_REAL_KEY");
}
