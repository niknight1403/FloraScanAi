import { PlantAnalysisResponseSchema, type PlantAnalysis } from "./plant-analysis";

/** Seed fixture only: these example findings are not observations from a user's photo. */
export const DEMO_PLANT_ANALYSIS: PlantAnalysis = PlantAnalysisResponseSchema.parse({
  growth_stage_estimate: "veg",
  confidence: 0.87,
  plant_identification: "cannabis",
  plant_identification_confidence: 0.95,
  plant_identification_evidence: ["Demo-Beispiel für Cannabispflege; keine Pflanzenart aus einem echten Foto erkannt."],
  plant_sex_estimate: "undetermined",
  sex_confidence: 0,
  sex_evidence: [],
  sex_evidence_codes: [],
  health_score: 86,
  actionable_recommendations: [
    {
      id: "demo-lst-01",
      type: "lst",
      priority: "medium",
      title: "Seitentrieb sanft führen",
      why_visible:
        "Beispielhinweis: Die Demo-Daten zeigen einen kräftigen Seitentrieb, der noch flexibel wirkt. Das ist keine Beobachtung aus einem echten Foto.",
      step_by_step: [
        "Einen weichen Pflanzenbinder bereitlegen.",
        "Den Trieb langsam in kleinen Schritten nach außen führen.",
        "Den Hauptstamm nicht knicken und den Halt nach einem Tag prüfen.",
      ],
      risk_level: "low",
      wait_conditions: [
        "Nicht biegen, wenn der Stiel trocken, spröde oder bereits gespannt wirkt.",
      ],
    },
    {
      id: "demo-pest-01",
      type: "pest_check",
      priority: "low",
      title: "Blattunterseiten kontrollieren",
      why_visible:
        "Beispielhafte Routinekontrolle; in den Demo-Daten ist kein konkreter Schädlingsbefall festgestellt.",
      step_by_step: [
        "Zwei bis drei Blattunterseiten bei hellem, diffusem Licht ansehen.",
        "Auf feine Gespinste, bewegliche Punkte und neue Flecken achten.",
        "Bei Auffälligkeiten ein scharfes Makrofoto aufnehmen.",
      ],
      risk_level: "low",
      wait_conditions: [],
    },
  ],
  visual_findings: [
    "Demo-Befund: gleichmäßig grüne Blattfarbe (nicht aus einem Nutzerfoto erkannt).",
    "Demo-Befund: keine sichtbaren Schädlinge dokumentiert.",
  ],
  disclaimer:
    "Dies ist eine gekennzeichnete Beispielanalyse und keine Auswertung eines echten Pflanzenfotos. Kultivierungshinweise sind probabilistisch, keine medizinische Beratung und nur unter Beachtung der örtlichen Gesetze zu nutzen.",
  mode: "fixture",
});

export function getDemoPlantAnalysis(): PlantAnalysis {
  return PlantAnalysisResponseSchema.parse(DEMO_PLANT_ANALYSIS);
}
