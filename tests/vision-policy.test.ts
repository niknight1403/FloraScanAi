import { describe, expect, it } from "vitest";
import { resolveVisionPolicy } from "../server/plant-analysis/vision-policy";
import { normalizeProviderBaseUrl } from "../server/plant-analysis/provider-url";
import { legacyStorageProxyEnabled } from "../server/_core/legacy-feature-policy";

describe("server-side vision policy", () => {
  it("blocks live providers when the server is in mock mode", () => {
    expect(resolveVisionPolicy("openai", "gpt-4o-mini", {})).toEqual({ allowed: false, reason: "provider_not_allowed" });
  });
  it("allows only the configured default model unless explicitly expanded", () => {
    const env = { VISION_PROVIDER: "openai" };
    expect(resolveVisionPolicy("openai", "gpt-4o-mini", env).allowed).toBe(true);
    expect(resolveVisionPolicy("openai", "other", env)).toEqual({ allowed: false, reason: "model_not_allowed" });
    expect(resolveVisionPolicy("openai", "other", { ...env, VISION_ALLOWED_MODELS_OPENAI: "other" }).allowed).toBe(true);
  });
  it("does not apply one provider's configured default to another", () => {
    const env = { VISION_PROVIDER: "openai", VISION_MODEL: "custom", VISION_ALLOWED_PROVIDERS: "openai,gemini" };
    expect(resolveVisionPolicy("gemini", undefined, env)).toEqual({ allowed: true, provider: "gemini", model: "gemini-3.5-flash-lite" });
  });
  it("allows local inference only when explicitly configured and keeps its model allowlisted", () => {
    expect(resolveVisionPolicy("local", undefined, { VISION_PROVIDER: "local" })).toEqual({
      allowed: true, provider: "local", model: "gemma3:4b",
    });
    expect(resolveVisionPolicy("local", undefined, { VISION_PROVIDER: "mock" })).toEqual({
      allowed: false, reason: "provider_not_allowed",
    });
    expect(resolveVisionPolicy("local", "unapproved", { VISION_PROVIDER: "local" })).toEqual({
      allowed: false, reason: "model_not_allowed",
    });
  });
  it("rejects invalid server provider configuration", () => {
    expect(resolveVisionPolicy("mock", undefined, { VISION_PROVIDER: "invalid" })).toEqual({ allowed: false, reason: "invalid_provider_config" });
  });
});

describe("server-side transport and legacy proxy", () => {
  it("requires HTTPS and rejects credentials, query and fragment", () => {
    expect(normalizeProviderBaseUrl("https://provider.example/v1/")).toBe("https://provider.example/v1");
    for (const address of ["http://provider.example", "https://a:b@provider.example", "https://provider.example?key=x", "https://provider.example#x"]) {
      expect(() => normalizeProviderBaseUrl(address)).toThrow();
    }
  });
  it("disables legacy storage without an explicit opt-in", () => {
    expect(legacyStorageProxyEnabled({})).toBe(false);
    expect(legacyStorageProxyEnabled({ ENABLE_LEGACY_STORAGE_PROXY: "true" })).toBe(true);
  });
});
