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

export const CANNABIS_ANALYSIS_PROFILE = "cannabis-review-v1";

export const CutEvidenceSchema = z.object({
  target: z.string().trim().min(12).max(160),
  photos: z.array(z.number().int().min(1).max(3)).length(2),
}).strict();
const StressAssessmentSchema = z.enum(["visible", "not_seen", "uncertain"]);

export const ActionableRecommendationSchema = z
  .object({
    id: z.string().min(1).max(80),
    type: RecommendationTypeSchema,
    priority: PrioritySchema,
    title: z.string().min(1).max(120),
    why_visible: z.string().min(1).max(400),
    cut_evidence: CutEvidenceSchema.optional(),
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
    visible_stress: StressAssessmentSchema.optional(),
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

export const CUTTING_ACTION_TYPES = new Set<ActionableRecommendation["type"]>([
  "topping",
  "fim",
  "defoliation",
  "lollipopping",
] as const);

/** A cannabis-specific result is accepted only with a high-confidence, explicit identity assessment. */
export function enforceCannabisIdentityGuardrail(result: PlantAnalysis): PlantAnalysis {
  // A result that already is a safe fallback keeps its more specific reason.
  if (result.mode === "safe_fallback") return result;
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

/**
 * A model can propose a cut. This policy may only narrow its output, never invent a target.
 * Photo numbers refer to multipart upload order, not a sensor or pixel-level confirmation.
 */
export function applyCutReview(result: PlantAnalysis, photoCount = 3, photoDigests?: readonly string[]): PlantAnalysis {
  if (result.mode !== "live") return result;
  const proposals = result.actionable_recommendations.filter((action) => CUTTING_ACTION_TYPES.has(action.type));
  if (!proposals.length) return result;
  const [cut] = proposals;
  const evidence = cut?.cut_evidence;
  const count = Number.isInteger(photoCount) ? Math.min(photoCount, 3) : 0;
  if (
    proposals.length === 1 &&
    result.plant_identification === "cannabis" &&
    result.plant_identification_confidence >= 0.8 &&
    result.plant_identification_evidence.some((item) => item.trim().length > 0) &&
    result.growth_stage_estimate === "veg" &&
    result.confidence >= 0.82 &&
    result.visible_stress === "not_seen" &&
    result.health_score >= 75 &&
    cut.risk_level !== "high" &&
    cut.wait_conditions.length > 0 &&
    evidence &&
    new Set(evidence.photos).size === 2 &&
    evidence.photos.every((index) => index >= 1 && index <= count) &&
    (!photoDigests || new Set(evidence.photos.map((index) => photoDigests[index - 1])).size === 2)
  ) return result;

  const wait: ActionableRecommendation = {
    ...makeSafeFallback("Der Schnitt ist anhand der Fotos nicht eindeutig genug begründet.").actionable_recommendations[0]!,
    id: "cannabis-cut-review-wait",
    title: "Kein Blatt oder Trieb zum Schnitt empfohlen",
    why_visible: "Für einen Schnitt braucht es eine eindeutig sichtbare Stelle in zwei Perspektiven, eine ausreichend sichere Wachstumsphase und keinen erkennbaren Stress.",
    step_by_step: [
      "Lass Blätter und Triebe vorerst an der Pflanze.",
      "Fotografiere die ganze Pflanze und dieselbe betroffene Stelle noch einmal von der Seite.",
    ],
  };
  return {
    ...result,
    actionable_recommendations: [
      wait,
      ...result.actionable_recommendations.filter((action) => !CUTTING_ACTION_TYPES.has(action.type) && action.id !== wait.id),
    ].slice(0, 12),
  };
}

/** Old app versions use a strict schema; do not send fields they cannot parse. */
export function legacyPlantAnalysisResponse(result: PlantAnalysis) {
  const { visible_stress: _stress, ...body } = result;
  return {
    ...body,
    actionable_recommendations: body.actionable_recommendations.map(({ cut_evidence: _cut, ...action }) => action),
  };
}

/** Normalize old stored scans and re-apply current conservative rules without mutating storage. */
export function normalizeStoredPlantAnalysis(value: unknown): PlantAnalysis {
  const parsed = PlantAnalysisResponseSchema.parse(value);
  const confidenceChecked = enforceConfidenceGuardrail(parsed);
  const identityChecked = enforceCannabisIdentityGuardrail(confidenceChecked);
  return applyCutReview(enforcePlantSexGuardrail(identityChecked));
}

/**
 * Provider models, especially small local ones, frequently return near-miss JSON: enum unions
 * copied verbatim ("cannabis|not_cannabis"), numbers as strings or missing optional arrays.
 * This coercion maps such output onto the contract with conservative defaults so that a single
 * cosmetic deviation does not discard an otherwise usable, evidence-backed observation.
 * Anything still outside the contract is rejected by the schema parse below.
 */
export function coerceProviderAnalysis(raw: unknown): PlantAnalysis {
  const source = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;

  const pickEnum = (value: unknown, allowed: readonly string[], fallback: string) => {
    if (typeof value !== "string") return fallback;
    const normalize = (input: string) => input.trim().toLowerCase().replace(/[\s-]+/g, "_");
    const direct = normalize(value);
    if (allowed.includes(direct)) return direct;
    const parts = value.split(/[|/,;]+/).map(normalize).filter(Boolean);
    const matches = allowed.filter((option) => parts.includes(option));
    return matches.length === 1 ? matches[0] : fallback;
  };

  const boundedNumber = (value: unknown, min: number, max: number, fallback: number) => {
    const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value.replace(",", ".")) : Number.NaN;
    return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
  };

  const stringList = (value: unknown, limit: number, maxLength: number) => {
    const list = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
    return list
      .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      .map((item) => item.trim().slice(0, maxLength))
      .slice(0, limit);
  };

  const recommendations = (Array.isArray(source.actionable_recommendations) ? source.actionable_recommendations : [])
    .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
    .slice(0, 12)
    .map((item, index) => {
      const type = pickEnum(item.type, [...RecommendationTypeSchema.options], "wait");
      const steps = stringList(item.step_by_step, 8, 240);
      const title = typeof item.title === "string" ? item.title.trim().slice(0, 120) : "";
      const whyVisible = typeof item.why_visible === "string" ? item.why_visible.trim().slice(0, 400) : "";
      if (!title || !whyVisible || steps.length === 0) return null;
      const cutEvidence = CutEvidenceSchema.safeParse(item.cut_evidence);
      return {
        ...(cutEvidence.success ? { cut_evidence: cutEvidence.data } : {}),
        id: typeof item.id === "string" && item.id.trim() ? item.id.trim().slice(0, 80) : `provider-action-${index + 1}`,
        type,
        priority: pickEnum(item.priority, [...PrioritySchema.options], "medium"),
        title,
        why_visible: whyVisible,
        step_by_step: steps,
        risk_level: pickEnum(item.risk_level, [...RiskLevelSchema.options], "moderate"),
        wait_conditions: stringList(item.wait_conditions, 6, 240),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const candidate = {
    growth_stage_estimate: pickEnum(source.growth_stage_estimate, [...GrowthStageSchema.options], "unknown"),
    confidence: boundedNumber(source.confidence, 0, 1, 0),
    plant_identification: pickEnum(source.plant_identification, [...PlantIdentificationSchema.options], "uncertain"),
    plant_identification_confidence: boundedNumber(source.plant_identification_confidence, 0, 1, 0),
    plant_identification_evidence: stringList(source.plant_identification_evidence, 6, 240),
    plant_sex_estimate: pickEnum(source.plant_sex_estimate, [...PlantSexEstimateSchema.options], "undetermined"),
    sex_confidence: boundedNumber(source.sex_confidence, 0, 1, 0),
    sex_evidence: stringList(source.sex_evidence, 6, 240),
    sex_evidence_codes: stringList(source.sex_evidence_codes, 2, 60)
      .map((code) => pickEnum(code, [...SexEvidenceCodeSchema.options], ""))
      .filter((code): code is "female_pistils" | "male_pollen_sacs" => code === "female_pistils" || code === "male_pollen_sacs"),
    health_score: Math.round(boundedNumber(source.health_score, 0, 100, 50)),
    visible_stress: StressAssessmentSchema.safeParse(source.visible_stress).data,
    actionable_recommendations: recommendations,
    visual_findings: stringList(source.visual_findings, 16, 240),
    disclaimer:
      typeof source.disclaimer === "string" && source.disclaimer.trim().length >= 20
        ? source.disclaimer.trim().slice(0, 700)
        : "Wahrscheinlichkeitsbasierte Bildhinweise, keine medizinische Beratung. Maßnahmen nur im Rahmen der örtlichen Gesetze umsetzen.",
    mode: "live" as const,
  };

  return PlantAnalysisResponseSchema.parse(candidate);
}

/**
 * Provider-facing JSON schema for structured output. Providers that support it are asked for this
 * schema directly, which keeps small local models inside the contract; others use plain JSON mode.
 */
export const PLANT_ANALYSIS_JSON_SCHEMA: Record<string, unknown> | undefined = (() => {
  try {
    const generated = z.toJSONSchema(PlantAnalysisResponseSchema, { io: "output" }) as Record<string, unknown>;
    const { $schema: _schema, ...rest } = generated;
    return { ...rest, properties: { ...(rest.properties as Record<string, unknown>), mode: { const: "live" } } };
  } catch {
    return undefined;
  }
})();
