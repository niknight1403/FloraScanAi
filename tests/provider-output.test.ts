import { afterEach, describe, expect, it, vi } from "vitest";
import {
  coerceProviderAnalysis,
  enforceCannabisIdentityGuardrail,
  enforceConfidenceGuardrail,
  makeSafeFallback,
} from "@shared/plant-analysis";
import { analyzePlantWithVision } from "../server/plant-analysis/vision-adapter";
import { resolveVisionPolicy } from "../server/plant-analysis/vision-policy";

const originalEnv = { ...process.env };

afterEach(() => {
  vi.unstubAllGlobals();
  process.env = { ...originalEnv };
});

describe("provider output coercion", () => {
  it("repairs enum unions, string numbers and near-miss arrays", () => {
    const result = coerceProviderAnalysis({
      growth_stage_estimate: "seedling|veg|flower|unknown",
      confidence: "0,62",
      plant_identification: "cannabis|not_cannabis|uncertain",
      plant_identification_confidence: 1.4,
      plant_identification_evidence: "sichtbare Blütenstände",
      plant_sex_estimate: "Female",
      sex_confidence: "0.85",
      sex_evidence: ["sichtbare Pistillen"],
      sex_evidence_codes: ["female_pistils", "unbekannt"],
      health_score: "88.6",
      actionable_recommendations: [
        {
          id: "warten",
          type: "wait",
          priority: "high",
          title: "Beobachten",
          why_visible: "Vorblüten sind noch nicht eindeutig",
          step_by_step: "In zwei Tagen erneut fotografieren",
          risk_level: "low",
          wait_conditions: ["klarere Aufnahme"],
        },
        { title: "ohne Begründung" },
      ],
      visual_findings: ["gleichmäßiges Grün", 42, ""],
      disclaimer: "Kurzer Hinweis",
      mode: "live",
      unerwartetes_feld: true,
    });

    expect(result.mode).toBe("live");
    expect(result.growth_stage_estimate).toBe("unknown");
    expect(result.plant_identification).toBe("uncertain");
    expect(result.plant_identification_confidence).toBe(1);
    expect(result.plant_identification_evidence).toEqual(["sichtbare Blütenstände"]);
    expect(result.confidence).toBeCloseTo(0.62);
    expect(result.plant_sex_estimate).toBe("female");
    expect(result.sex_evidence_codes).toEqual(["female_pistils"]);
    expect(result.health_score).toBe(89);
    expect(result.actionable_recommendations).toHaveLength(1);
    expect(result.actionable_recommendations[0].step_by_step).toEqual(["In zwei Tagen erneut fotografieren"]);
    expect(result.visual_findings).toEqual(["gleichmäßiges Grün"]);
    expect(result.disclaimer.length).toBeGreaterThanOrEqual(20);
    expect(Object.keys(result)).not.toContain("unerwartetes_feld");
  });

  it("falls back to conservative defaults for an unusable payload", () => {
    const result = coerceProviderAnalysis("keine strukturierte Antwort");
    expect(result.mode).toBe("live");
    expect(result.growth_stage_estimate).toBe("unknown");
    expect(result.plant_identification).toBe("uncertain");
    expect(result.health_score).toBe(50);
    expect(result.actionable_recommendations).toEqual([]);
  });
});

describe("guardrail reasons", () => {
  it("keeps the specific low-confidence reason instead of rewording it as an identity problem", () => {
    const lowConfidence = enforceConfidenceGuardrail(
      coerceProviderAnalysis({ growth_stage_estimate: "veg", confidence: 0.3, plant_identification: "cannabis", plant_identification_confidence: 0.9, plant_identification_evidence: ["gezackte Blätter"] }),
    );
    const guarded = enforceCannabisIdentityGuardrail(lowConfidence);
    expect(guarded.mode).toBe("safe_fallback");
    expect(guarded.actionable_recommendations[0].why_visible).toContain("zu unsicher");
    expect(enforceCannabisIdentityGuardrail(makeSafeFallback("eigener Grund")).actionable_recommendations[0].why_visible).toBe("eigener Grund");
  });
});

describe("local provider configuration", () => {
  it("uses VISION_LOCAL_MODEL as the allowlisted default for local inference", () => {
    const env = { VISION_PROVIDER: "local", VISION_LOCAL_MODEL: "moondream" };
    expect(resolveVisionPolicy(undefined, undefined, env)).toEqual({ allowed: true, provider: "local", model: "moondream" });
    expect(resolveVisionPolicy("local", "moondream", env).allowed).toBe(true);
    expect(resolveVisionPolicy("local", "gemma3:4b", env)).toEqual({ allowed: false, reason: "model_not_allowed" });
  });
});

describe("structured output negotiation", () => {
  it("asks for a JSON schema first and retries in plain JSON mode when the provider rejects it", async () => {
    const bodies: Array<Record<string, unknown>> = [];
    const original = { ...process.env };
    process.env.VISION_PROVIDER = "openai";
    process.env.VISION_OPENAI_API_KEY = "fake-test-key";
    delete process.env.VISION_BASE_URL;

    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      if (bodies.length === 1) return new Response("unsupported", { status: 400 });
      const content = JSON.stringify({
        growth_stage_estimate: "veg",
        confidence: 0.7,
        plant_identification: "cannabis",
        plant_identification_confidence: 0.9,
        plant_identification_evidence: ["gezackte Blätter"],
        health_score: 78,
        actionable_recommendations: [],
        visual_findings: ["kräftiges Grün"],
        disclaimer: "Wahrscheinlichkeitsbasierte Hinweise, keine medizinische Beratung.",
      });
      return new Response(JSON.stringify({ choices: [{ message: { content } }] }));
    });

    const result = await analyzePlantWithVision([{ mimeType: "image/jpeg", bytes: Buffer.from([0xff, 0xd8, 0xff]) }], {}, "openai");

    expect(bodies).toHaveLength(2);
    expect((bodies[0].response_format as { type: string }).type).toBe("json_schema");
    expect((bodies[1].response_format as { type: string }).type).toBe("json_object");
    expect(result.mode).toBe("live");
    expect(result.plant_identification).toBe("cannabis");
    process.env = original;
  });
});
