import { afterEach, describe, expect, it, vi } from "vitest";
import {
  enforceCannabisIdentityGuardrail,
  enforceConfidenceGuardrail,
  enforcePlantSexGuardrail,
  makeSafeFallback,
  normalizeStoredPlantAnalysis,
  PlantAnalysisResponseSchema,
  AnalyzePlantRequestSchema,
} from "@shared/plant-analysis";
import { DEMO_PLANT_ANALYSIS, getDemoPlantAnalysis } from "@shared/plant-analysis-fixture";
import { analyzePlantWithVision, getVisionModel, providerKey } from "../server/plant-analysis/vision-adapter";
import { detectImageMime } from "../server/plant-analysis/image-mime";
import { normalizeApiEndpoint } from "../lib/api-url";

const originalEnv = { ...process.env };

afterEach(() => {
  vi.unstubAllGlobals();
  process.env = { ...originalEnv };
});

describe("Plant analysis Zod contract", () => {
  it("accepts the seeded demo and rejects undeclared output fields", () => {
    expect(PlantAnalysisResponseSchema.parse(DEMO_PLANT_ANALYSIS).mode).toBe("fixture");
    expect(() => PlantAnalysisResponseSchema.parse({ ...DEMO_PLANT_ANALYSIS, extra: true })).toThrow();
  });

  it("defaults missing sex fields for older saved scans", () => {
    const {
      plant_identification: _identity,
      plant_identification_confidence: _identityConfidence,
      plant_identification_evidence: _identityEvidence,
      plant_sex_estimate: _sex,
      sex_confidence: _confidence,
      sex_evidence: _evidence,
      sex_evidence_codes: _codes,
      ...oldScan
    } = DEMO_PLANT_ANALYSIS;
    const parsed = PlantAnalysisResponseSchema.parse(oldScan);
    expect(parsed.plant_identification).toBe("uncertain");
    expect(parsed.plant_identification_confidence).toBe(0);
    expect(parsed.plant_identification_evidence).toEqual([]);
    expect(parsed.plant_sex_estimate).toBe("undetermined");
    expect(parsed.sex_confidence).toBe(0);
    expect(parsed.sex_evidence).toEqual([]);
    expect(parsed.sex_evidence_codes).toEqual([]);

    const normalized = normalizeStoredPlantAnalysis(oldScan);
    expect(normalized.mode).toBe("safe_fallback");
    expect(normalized.actionable_recommendations.map((item) => item.type)).toEqual(["wait"]);
  });

  it("validates optional plant context and bounds week/model inputs", () => {
    expect(AnalyzePlantRequestSchema.parse({ stage: "veg", medium: "coco", week: 8, provider: "mock" }).week).toBe(8);
    expect(AnalyzePlantRequestSchema.safeParse({ week: 33 }).success).toBe(false);
    expect(AnalyzePlantRequestSchema.safeParse({ stage: "late-flower" }).success).toBe(false);
  });

  it("creates a low-confidence result with only a wait recommendation", () => {
    const fallback = makeSafeFallback("Unscharfes Bild.");
    expect(fallback.confidence).toBe(0);
    expect(fallback.actionable_recommendations.map((item) => item.type)).toEqual(["wait"]);
    expect(fallback.visual_findings).toEqual([]);
    expect(fallback.plant_identification).toBe("uncertain");
    expect(fallback.mode).toBe("safe_fallback");
  });

  it("removes all action advice when confidence is below the safe threshold", () => {
    const result = enforceConfidenceGuardrail({ ...getDemoPlantAnalysis(), confidence: 0.2, mode: "live" });
    expect(result.actionable_recommendations.map((item) => item.type)).toEqual(["wait"]);
    expect(result.visual_findings).toEqual([]);
    expect(result.mode).toBe("safe_fallback");
  });

  it("blocks cannabis-specific advice unless identity confidence and visible evidence are explicit", () => {
    const base = { ...getDemoPlantAnalysis(), mode: "live" as const };
    const uncertain = enforceCannabisIdentityGuardrail({
      ...base,
      plant_identification: "uncertain",
      plant_identification_confidence: 0.95,
    });
    expect(uncertain.mode).toBe("safe_fallback");
    expect(uncertain.actionable_recommendations.map((item) => item.type)).toEqual(["wait"]);
    expect(uncertain.visual_findings).toEqual([]);

    const unsupported = enforceCannabisIdentityGuardrail({
      ...base,
      plant_identification_evidence: [],
    });
    expect(unsupported.mode).toBe("safe_fallback");
    expect(unsupported.actionable_recommendations.map((item) => item.type)).toEqual(["wait"]);
  });

  it("keeps a non-cannabis classification informational and never returns care actions", () => {
    const result = enforceCannabisIdentityGuardrail({
      ...getDemoPlantAnalysis(),
      mode: "live",
      plant_identification: "not_cannabis",
      plant_identification_confidence: 0.9,
      plant_identification_evidence: ["Sichtbare Blatt- und Blütenstruktur passt nicht sicher zu Cannabis."],
    });
    expect(result.plant_identification).toBe("not_cannabis");
    expect(result.mode).toBe("safe_fallback");
    expect(result.actionable_recommendations.map((item) => item.type)).toEqual(["wait"]);
  });

  it("keeps sex undetermined without strong visible evidence or separate confidence", () => {
    const base = {
      ...getDemoPlantAnalysis(), mode: "live" as const, plant_sex_estimate: "male" as const,
      sex_confidence: 0.79, sex_evidence: ["Pollen sacs visible"],
      sex_evidence_codes: ["male_pollen_sacs"] as ("female_pistils" | "male_pollen_sacs")[],
    };
    const guarded = enforcePlantSexGuardrail(base);
    expect(guarded.plant_sex_estimate).toBe("undetermined");
    expect(guarded.sex_confidence).toBe(0);
    expect(guarded.sex_evidence).toEqual([]);
    expect(guarded.sex_evidence_codes).toEqual([]);
  });

  it("preserves a candidate sex estimate only with matching pre-flower evidence and high confidence", () => {
    const candidate = {
      ...getDemoPlantAnalysis(), mode: "live" as const, plant_sex_estimate: "female" as const,
      sex_confidence: 0.86, sex_evidence: ["Pistils visible at two nodes"],
      sex_evidence_codes: ["female_pistils"] as ("female_pistils" | "male_pollen_sacs")[],
    };
    expect(enforcePlantSexGuardrail(candidate).plant_sex_estimate).toBe("female");

    const mismatched = enforcePlantSexGuardrail({
      ...candidate,
      sex_evidence_codes: ["male_pollen_sacs"],
    });
    expect(mismatched.plant_sex_estimate).toBe("undetermined");
  });
});

describe("Vision adapter", () => {
  it("keeps local images on loopback and ignores client model, external base and cloud credentials", async () => {
    process.env.VISION_PROVIDER = "local";
    process.env.VISION_LOCAL_MODEL = "local-vision";
    process.env.VISION_BASE_URL = "https://example.invalid";
    process.env.VISION_API_KEY = "must-not-leak";
    const send = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(DEMO_PLANT_ANALYSIS) } }] })));
    vi.stubGlobal("fetch", send);
    const result = await analyzePlantWithVision([{ mimeType: "image/png", bytes: Buffer.from("abc") }], {}, "local", "other");
    expect(result.mode).toBe("live");
    expect(send).toHaveBeenCalledTimes(1);
    const [url, init] = send.mock.calls[0]!;
    expect(url).toBe("http://127.0.0.1:11434/v1/chat/completions");
    expect(init?.redirect).toBe("error");
    expect(new Headers(init?.headers).has("authorization")).toBe(false);
    const body = JSON.parse(String(init?.body));
    expect(body.model).toBe("local-vision");
    expect(body.response_format.type).toBe("json_schema");
    const fields = body.response_format.json_schema.schema.properties;
    expect(fields.plant_sex_estimate.enum).toContain("undetermined");
    expect(fields).not.toHaveProperty("mode");
    expect(String(init?.body)).toContain("data:image/png;base64,YWJj");
  });

  it("allows more than 45 seconds for CPU inference and does not resubmit on timeout", async () => {
    vi.useFakeTimers();
    try {
      process.env.VISION_PROVIDER = "local";
      const send = vi.fn((_url: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new Error("timeout")));
        }));
      vi.stubGlobal("fetch", send);
      const pending = analyzePlantWithVision([{ mimeType: "image/png", bytes: Buffer.from("abc") }], {}, "local");
      await vi.advanceTimersByTimeAsync(46_000);
      expect(send.mock.calls[0]?.[1]?.signal?.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(255_000);
      expect((await pending).mode).toBe("safe_fallback");
      expect(send).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("requires server opt-in before local inference", async () => {
    process.env.VISION_PROVIDER = "mock";
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    expect((await analyzePlantWithVision([], {}, "local")).mode).toBe("safe_fallback");
    expect(send).not.toHaveBeenCalled();
  });

  it("never substitutes a fixture for uploaded photos in demo mode", async () => {
    const result = await analyzePlantWithVision(
      [{ mimeType: "image/jpeg", bytes: Buffer.from([255, 216, 255]) }], {}, "mock",
    );
    expect(result.mode).toBe("safe_fallback");
    expect(result.plant_sex_estimate).toBe("undetermined");
    expect(result.actionable_recommendations.map(item => item.type)).toEqual(["wait"]);
  });

  it("does not serve demo fixture data from the server mock provider", async () => {
    const result = await analyzePlantWithVision([], {}, "mock");
    expect(result.mode).toBe("safe_fallback");
    expect(result.plant_identification).toBe("uncertain");
    expect(result.actionable_recommendations.map((item) => item.type)).toEqual(["wait"]);
  });
  it("falls back safely when a live provider key is missing", async () => {
    delete process.env.VISION_OPENAI_API_KEY;
    delete process.env.VISION_API_KEY;
    const result = await analyzePlantWithVision([], {}, "openai");
    expect(result.mode).toBe("safe_fallback");
    expect(result.actionable_recommendations.map((item) => item.type)).toEqual(["wait"]);
  });

  it("does not reuse a generic key across provider choices", () => {
    process.env.VISION_PROVIDER = "openai";
    process.env.VISION_API_KEY = "server-only-placeholder";
    expect(providerKey("gemini")).toBeUndefined();
    expect(providerKey("openai")).toBe("server-only-placeholder");
  });

  it("selects documented defaults for each supported vision adapter", () => {
    expect(getVisionModel("openai")).toBe("gpt-4o-mini");
    expect(getVisionModel("gemini")).toBe("gemini-3.5-flash-lite");
    expect(getVisionModel("openrouter")).toBe("google/gemini-2.5-flash");
    expect(getVisionModel("gemini", "custom-model")).toBe("custom-model");
  });

  it("sends the Gemini key in a header rather than the URL", async () => {
    process.env.VISION_GEMINI_API_KEY = "unit-test-key";
    const payloadText = JSON.stringify(DEMO_PLANT_ANALYSIS);
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(
      JSON.stringify({ candidates: [{ content: { parts: [{ text: payloadText }] } }] }),
      { status: 200, headers: { "content-type": "application/json" } },
    ));
    vi.stubGlobal("fetch", fetchMock);

    const result = await analyzePlantWithVision([{ mimeType: "image/jpeg", bytes: Buffer.from([0xff, 0xd8, 0xff]) }], {}, "gemini");
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(result.mode).toBe("live");
    expect(String(url)).not.toContain("unit-test-key");
    expect(new Headers(init?.headers).get("x-goog-api-key")).toBe("unit-test-key");
  });

  it("rejects a provider response without confirmed cannabis identity", async () => {
    process.env.VISION_OPENAI_API_KEY = "unit-test-key";
    const unconfirmed = {
      ...DEMO_PLANT_ANALYSIS,
      plant_identification: "uncertain" as const,
      plant_identification_confidence: 0.99,
    };
    const fetchMock = vi.fn(async () => new Response(
      JSON.stringify({ choices: [{ message: { content: JSON.stringify(unconfirmed) } }] }),
      { status: 200, headers: { "content-type": "application/json" } },
    ));
    vi.stubGlobal("fetch", fetchMock);

    const result = await analyzePlantWithVision([{ mimeType: "image/jpeg", bytes: Buffer.from([0xff, 0xd8, 0xff]) }], {}, "openai");
    expect(result.mode).toBe("safe_fallback");
    expect(result.actionable_recommendations.map((item) => item.type)).toEqual(["wait"]);
    expect(result.visual_findings).toEqual([]);
  });
});

describe("Image upload validation", () => {
  it("detects JPEG, PNG, and WebP signatures rather than trusting the filename", () => {
    expect(detectImageMime(Buffer.from([0xff, 0xd8, 0xff, 0x00]))).toBe("image/jpeg");
    expect(detectImageMime(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(detectImageMime(Buffer.from("RIFF0000WEBP"))).toBe("image/webp");
    expect(detectImageMime(Buffer.from("not-an-image"))).toBeNull();
  });
});

describe("Analysis API address safety", () => {
  it("requires HTTPS remotely and allows HTTP only for local development addresses", () => {
    expect(normalizeApiEndpoint("https://api.florascan.example/", false)).toBe("https://api.florascan.example");
    expect(() => normalizeApiEndpoint("http://api.florascan.example", false)).toThrow();
    expect(normalizeApiEndpoint("http://192.168.1.23:3000", true)).toBe("http://192.168.1.23:3000");
    expect(() => normalizeApiEndpoint("http://192.168.1.23:3000", false)).toThrow();
  });

  it("keeps loopback HTTP usable in release builds while remote hosts stay HTTPS-only", () => {
    expect(normalizeApiEndpoint("http://localhost:3000", false)).toBe("http://localhost:3000");
    expect(normalizeApiEndpoint("http://127.0.0.1:3000/", false)).toBe("http://127.0.0.1:3000");
    expect(normalizeApiEndpoint("http://10.0.2.2:3000", false)).toBe("http://10.0.2.2:3000");
    expect(() => normalizeApiEndpoint("http://192.168.1.23:3000", false)).toThrow();
    expect(() => normalizeApiEndpoint("http://api.florascan.example", false)).toThrow();
  });

  it("rejects credentials and query parameters in the configured API base", () => {
    expect(() => normalizeApiEndpoint("https://user:password@api.florascan.example", false)).toThrow();
    expect(() => normalizeApiEndpoint("https://api.florascan.example?token=secret", false)).toThrow();
  });
});
