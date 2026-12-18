import type { PlantAnalysis } from "@shared/plant-analysis";

/** A fallback score is a placeholder, not a health assessment. */
export function journalAnalysisBadge(isDemo: boolean | undefined, analysis: PlantAnalysis): { label: string; tone: "amber" | "green" } {
  if (isDemo || analysis.mode === "fixture") return { label: "DEMO", tone: "amber" };
  const supported = analysis.mode === "live" && analysis.confidence >= 0.58
    && analysis.growth_stage_estimate !== "unknown"
    && analysis.plant_identification === "cannabis"
    && analysis.plant_identification_confidence >= 0.8
    && analysis.plant_identification_evidence.length > 0;
  if (!supported) return { label: "NICHT BESTIMMBAR", tone: "amber" };
  return { label: `${analysis.health_score} / 100`, tone: analysis.health_score >= 75 ? "green" : "amber" };
}
