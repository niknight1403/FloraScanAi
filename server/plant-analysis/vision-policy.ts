/** Server-side provider allowlist. This is not a quota or authentication system. */
export type VisionProvider = "mock" | "local" | "openai" | "gemini" | "openrouter";
export type LiveVisionProvider = Exclude<VisionProvider, "mock">;
export const DEFAULT_MODELS: Record<LiveVisionProvider, string> = {
  local: "gemma3:4b",
  openai: "gpt-4o-mini",
  gemini: "gemini-3.5-flash-lite",
  openrouter: "google/gemini-2.5-flash",
};

type Env = Record<string, string | undefined>;
type Decision =
  | { allowed: true; provider: VisionProvider; model: string | undefined }
  | { allowed: false; reason: "provider_not_allowed" | "model_not_allowed" | "invalid_provider_config" };

function csv(value: string | undefined): string[] {
  return (value ?? "").split(",").map((item) => item.trim()).filter(Boolean);
}
function isProvider(value: string): value is VisionProvider {
  return value === "mock" || value === "local" || value === "openai" || value === "gemini" || value === "openrouter";
}

export function resolveVisionPolicy(
  requestedProvider: VisionProvider | undefined,
  requestedModel: string | undefined,
  env: Env,
): Decision {
  const configured = env.VISION_PROVIDER?.trim() || "mock";
  if (!isProvider(configured)) return { allowed: false, reason: "invalid_provider_config" };
  const provider = requestedProvider ?? configured;
  if (!isProvider(provider)) return { allowed: false, reason: "provider_not_allowed" };
  // Legacy mock requests are accepted for compatibility; adapter returns a safe fallback, not a fixture.
  if (provider === "mock") return { allowed: true, provider, model: undefined };

  const configuredAllowlist = csv(env.VISION_ALLOWED_PROVIDERS);
  const allowedProviders = configuredAllowlist.length ? configuredAllowlist : [configured];
  if (!allowedProviders.includes(provider)) return { allowed: false, reason: "provider_not_allowed" };

  const modelSetting = provider === configured
    ? (provider === "local" ? env.VISION_LOCAL_MODEL?.trim() || env.VISION_MODEL?.trim() : env.VISION_MODEL?.trim())
    : undefined;
  const defaultModel = modelSetting || DEFAULT_MODELS[provider];
  const model = requestedModel?.trim() || defaultModel;
  const configuredModels = csv(env[`VISION_ALLOWED_MODELS_${provider.toUpperCase()}`]);
  const allowedModels = configuredModels.length ? configuredModels : [defaultModel];
  if (!allowedModels.includes(model)) return { allowed: false, reason: "model_not_allowed" };
  return { allowed: true, provider, model };
}
