import { z } from "zod";

export const GrowthStageSchema = z.enum(["seedling", "veg", "flower", "unknown"]);
export const PlantSexEstimateSchema = z.enum(["female", "male", "intersex", "undetermined"]);
export const PlantIdentificationSchema = z.enum(["cannabis", "not_cannabis", "uncertain"]);
export const SexEvidenceCodeSchema = z.enum(["female_pistils", "male_pollen_sacs"]);
export const RecommendationTypeSchema = z.enum([
  "topping",
  "fim",
  "lst",
  "defoliation",
  "lollipopping",
  "watering",
  "nutrition",
  "pest_check",
  "wait",
]);
export const PrioritySchema = z.enum(["low", "medium", "high"]);
export const RiskLevelSchema = z.enum(["low", "moderate", "high"]);

export const PlantContextSchema = z
  .object({
    stage: z.enum(["seedling", "veg", "flower"]).optional(),
    medium: z.enum(["soil", "coco", "hydro"]).optional(),
    strain_type: z.enum(["auto", "photo"]).optional(),
    week: z.number().int().min(1).max(32).optional(),
  })
  .strict();

export const AnalyzePlantRequestSchema = PlantContextSchema.extend({
  provider: z.enum(["mock", "local", "openai", "gemini", "openrouter"]).optional(),
  model: z.string().trim().min(1).max(120).optional(),
}).strict();

export const ActionableRecommendationSchema = z
  .object({
    id: z.string().min(1).max(80),
    type: RecommendationTypeSchema,
    priority: PrioritySchema,
    title: z.string().min(1).max(120),
    why_visible: z.string().min(1).max(400),
    step_by_step: z.array(z.string().min(1).max(240)).min(1).max(8),
    risk_level: RiskLevelSchema,
    wait_conditions: z.array(z.string().min(1).max(240)).max(6),
  })
  .strict();

export const PlantAnalysisResponseSchema = z
  .object({
    growth_stage_estimate: GrowthStageSchema,
    confidence: z.number().min(0).max(1),
    plant_identification: PlantIdentificationSchema.default("uncertain"),
    plant_identification_confidence: z.number().min(0).max(1).default(0),
    plant_identification_evidence: z.array(z.string().min(1).max(240)).max(6).default([]),
    plant_sex_estimate: PlantSexEstimateSchema.default("undetermined"),
    sex_confidence: z.number().min(0).max(1).default(0),
    sex_evidence: z.array(z.string().min(1).max(240)).max(6).default([]),
    sex_evidence_codes: z.array(SexEvidenceCodeSchema).max(2).default([]),
    health_score: z.number().int().min(0).max(100),
    actionable_recommendations: z.array(ActionableRecommendationSchema).max(12),
    visual_findings: z.array(z.string().min(1).max(240)).max(16),
    disclaimer: z.string().min(20).max(700),
    mode: z.enum(["live", "fixture", "safe_fallback"]),
  })
  .strict();

export type PlantContext = z.infer<typeof PlantContextSchema>;
export type AnalyzePlantRequest = z.infer<typeof AnalyzePlantRequestSchema>;
export type ActionableRecommendation = z.infer<typeof ActionableRecommendationSchema>;
export type PlantAnalysis = z.infer<typeof PlantAnalysisResponseSchema>;
export type PlantIdentification = z.infer<typeof PlantIdentificationSchema>;

export const CUTTING_ACTION_TYPES = new Set([
  "topping",
  "fim",
  "defoliation",
  "lollipopping",
] as const);

/** A cannabis-specific result is accepted only with a high-confidence, explicit identity assessment. */
export function enforceCannabisIdentityGuardrail(result: PlantAnalysis): PlantAnalysis {
  const identityIsSupported =
    result.plant_identification_confidence >= 0.8 &&
    result.plant_identification_evidence.length > 0;

  if (result.plant_identification === "cannabis" && identityIsSupported) return result;

  if (result.plant_identification === "not_cannabis" && identityIsSupported) {
    return makeSafeFallback(
      "Das Bild wurde nicht verlässlich als Cannabispflanze eingeordnet. FloraScan gibt deshalb keine cannabis-spezifischen Maßnahmen aus.",
      {
        plant_identification: "not_cannabis",
        plant_identification_confidence: result.plant_identification_confidence,
        plant_identification_evidence: result.plant_identification_evidence,
      },
    );
  }

  return makeSafeFallback(
    "Die Pflanzenart ist im Bild nicht sicher als Cannabis bestätigt. Bitte nimm eine schärfere, besser beleuchtete Aufnahme auf.",
  );
}

/** Sex estimates need matching, sex-specific pre-flower evidence and stronger confidence. */
export function enforcePlantSexGuardrail(result: PlantAnalysis): PlantAnalysis {
  const codes = new Set(result.sex_evidence_codes);
  const matchesEstimate =
    (result.plant_sex_estimate === "female" && codes.has("female_pistils") && !codes.has("male_pollen_sacs")) ||
    (result.plant_sex_estimate === "male" && codes.has("male_pollen_sacs") && !codes.has("female_pistils")) ||
    (result.plant_sex_estimate === "intersex" && codes.has("female_pistils") && codes.has("male_pollen_sacs"));
  const hasEnoughEvidence =
    result.plant_identification === "cannabis" &&
    result.plant_sex_estimate !== "undetermined" &&
    result.confidence >= 0.58 &&
    result.sex_confidence >= 0.8 &&
    result.sex_evidence.length > 0 &&
    matchesEstimate;

  if (hasEnoughEvidence) return result;
  if (
    result.plant_sex_estimate === "undetermined" &&
    result.sex_confidence === 0 &&
    result.sex_evidence.length === 0 &&
    result.sex_evidence_codes.length === 0
  ) {
    return result;
  }
  return PlantAnalysisResponseSchema.parse({
    ...result,
    plant_sex_estimate: "undetermined",
    sex_confidence: 0,
    sex_evidence: [],
    sex_evidence_codes: [],
  });
}

export function makeSafeFallback(
  reason: string,
  identity: Partial<Pick<PlantAnalysis, "plant_identification" | "plant_identification_confidence" | "plant_identification_evidence">> = {},
): PlantAnalysis {
  return PlantAnalysisResponseSchema.parse({
    growth_stage_estimate: "unknown",
    confidence: 0,
    plant_identification: identity.plant_identification ?? "uncertain",
    plant_identification_confidence: identity.plant_identification_confidence ?? 0,
    plant_identification_evidence: identity.plant_identification_evidence ?? [],
    plant_sex_estimate: "undetermined",
    sex_confidence: 0,
    sex_evidence: [],
    sex_evidence_codes: [],
    health_score: 50,
    actionable_recommendations: [
      {
        id: "wait-for-clear-image",
        type: "wait",
        priority: "high",
        title: "Noch nicht schneiden — Bild neu aufnehmen",
        why_visible: reason,
        step_by_step: [
          "Vorerst keine Triebe oder Blätter entfernen.",
          "Pflanze bei gleichmäßigem Licht scharf und ohne Bewegungsunschärfe fotografieren.",
          "Gesamtpflanze und betroffene Stelle aus der Nähe erneut aufnehmen.",
        ],
        risk_level: "low",
        wait_conditions: [
          "Warten, bis klare, ausreichend beleuchtete Bilder vorliegen und eine verlässliche Analyse möglich ist.",
        ],
      },
    ],
    visual_findings: [],
    disclaimer:
      "Keine verlässliche bildgestützte Einschätzung verfügbar. Dies ist keine medizinische Beratung; Empfehlungen sind probabilistisch. Vor jeder Kultivierungsmaßnahme die örtlichen Gesetze beachten.",
    mode: "safe_fallback",
  });
}

/** Low confidence or an unknown stage must never be paired with health claims or action advice. */
export function enforceConfidenceGuardrail(result: PlantAnalysis): PlantAnalysis {
  if (result.confidence >= 0.58 && result.growth_stage_estimate !== "unknown") {
    return result;
  }

  return makeSafeFallback(
    "Die Bildanalyse ist zu unsicher, um einen sicheren Befund oder eine gezielte Maßnahme zu empfehlen. Bitte fotografiere Pflanzenspitze, Knoten und Blattunterseiten bei gleichmäßigem Licht erneut.",
  );
}

/** Normalize old stored scans and re-apply current conservative rules without mutating storage. */
export function normalizeStoredPlantAnalysis(value: unknown): PlantAnalysis {
  const parsed = PlantAnalysisResponseSchema.parse(value);
  const confidenceChecked = enforceConfidenceGuardrail(parsed);
  const identityChecked = enforceCannabisIdentityGuardrail(confidenceChecked);
  return enforcePlantSexGuardrail(identityChecked);
}
