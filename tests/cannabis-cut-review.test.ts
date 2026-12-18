import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyCutReview, coerceProviderAnalysis, legacyPlantAnalysisResponse,
  normalizeStoredPlantAnalysis, type PlantAnalysis,
} from "@shared/plant-analysis";
import { analyzePlantWithVision } from "../server/plant-analysis/vision-adapter";

const cut = {
  id: "lower-leaf",
  type: "defoliation",
  priority: "low",
  title: "Ein einzelnes Blatt prüfen",
  why_visible: "Dasselbe Blatt ist an der Gabelung des linken unteren Seitentriebs sichtbar.",
  step_by_step: ["Vergleiche die Stelle direkt an der Pflanze."],
  risk_level: "low",
  wait_conditions: ["Kein Schnitt bei Stresszeichen."],
  cut_evidence: { target: "Blatt links unterhalb der sichtbaren Seitentriebgabelung", photos: [1, 2] },
};
const observation = {
  growth_stage_estimate: "veg",
  plant_identification: "cannabis",
  plant_identification_confidence: 0.9,
  plant_identification_evidence: ["Mehrere gezackte fingerförmige Blattfiedern"],
  confidence: 0.88,
  health_score: 85,
  visible_stress: "not_seen",
  visual_findings: ["Seitentriebgabelung sichtbar"],
  actionable_recommendations: [cut],
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("cannabis cut review", () => {
  it("keeps a single referenced candidate from two distinct views", () => {
    const reviewed = applyCutReview(coerceProviderAnalysis(observation), 2);
    expect(reviewed.actionable_recommendations).toMatchObject([cut]);
  });

  it.each([
    { growth_stage_estimate: "flower" },
    { growth_stage_estimate: "seedling" },
    { visible_stress: "visible" },
    { visible_stress: "uncertain" },
    { visible_stress: undefined },
    { health_score: 60 },
    { confidence: 0.7 },
    { plant_identification: "uncertain" },
    { actionable_recommendations: [{ ...cut, cut_evidence: undefined }] },
    { actionable_recommendations: [{ ...cut, cut_evidence: { ...cut.cut_evidence, photos: [1, 1] } }] },
    { actionable_recommendations: [{ ...cut, cut_evidence: { ...cut.cut_evidence, photos: [2, 3] } }] },
    { actionable_recommendations: [cut, { ...cut, id: "different-cut", type: "topping" }] },
  ])("holds the cut while retaining visible observations: %j", (change) => {
    const result = applyCutReview(coerceProviderAnalysis({ ...observation, ...change }), 2);
    expect(result.visual_findings).toEqual(observation.visual_findings);
    expect(result.actionable_recommendations.map((item) => item.type)).toEqual(["wait"]);
  });

  it("does not accept identical images presented as two views", () => {
    const result = applyCutReview(coerceProviderAnalysis(observation), 2, ["same", "same"]);
    expect(result.actionable_recommendations[0]?.type).toBe("wait");
  });

  it("keeps older clients compatible and filters legacy data on the new client", () => {
    const result = applyCutReview(coerceProviderAnalysis(observation), 2);
    const old = legacyPlantAnalysisResponse(result);
    expect(old).not.toHaveProperty("visible_stress");
    expect(old.actionable_recommendations[0]).not.toHaveProperty("cut_evidence");
    expect(normalizeStoredPlantAnalysis(old).actionable_recommendations[0]?.type).toBe("wait");
  });

  it("checks actual uploaded count at the provider boundary without a second model call", async () => {
    vi.stubEnv("VISION_PROVIDER", "local");
    const payload = JSON.stringify({ choices: [{ message: { content: JSON.stringify(observation) } }] });
    const inference = vi.fn(async () => new Response(payload));
    vi.stubGlobal("fetch", inference);
    const result: PlantAnalysis = await analyzePlantWithVision([
      { mimeType: "image/jpeg", bytes: Buffer.from([255, 216, 255]) },
    ], {}, "local");
    expect(inference).toHaveBeenCalledTimes(1);
    expect(result.actionable_recommendations[0]?.type).toBe("wait");
  });
});
