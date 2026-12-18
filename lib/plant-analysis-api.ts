import Constants from "expo-constants";
import { Platform } from "react-native";
import { CANNABIS_ANALYSIS_PROFILE, PlantAnalysisResponseSchema, applyCutReview, makeSafeFallback, type PlantContext, type PlantAnalysis } from "@shared/plant-analysis";
import type { CapturedAngle } from "./journal-store";
import { normalizeApiEndpoint } from "./api-url";
import { withRequestTimeout } from "./request-timeout";

export type AnalysisSettings = {
  apiEndpoint: string;
  provider: "server" | "mock" | "local" | "openai" | "gemini" | "openrouter";
  model: string;
};

function getRuntimeApiEndpoint() {
  const extra = Constants.expoConfig?.extra as { apiBaseUrl?: string } | undefined;
  return process.env.EXPO_PUBLIC_API_BASE_URL || extra?.apiBaseUrl || "http://localhost:3000";
}

export const DEFAULT_ANALYSIS_SETTINGS: AnalysisSettings = {
  apiEndpoint: getRuntimeApiEndpoint(),
  provider: "server",
  model: "",
};

export async function requestPlantAnalysis(
  photos: CapturedAngle[],
  context: PlantContext,
  settings: AnalysisSettings,
): Promise<PlantAnalysis> {
  // Three backend attempts may take up to 135 seconds plus retry delays.
  return withRequestTimeout(async (signal) => {
    const form = new FormData();
    form.append("analysis_profile", CANNABIS_ANALYSIS_PROFILE);
    if (context.stage) form.append("stage", context.stage);
    if (context.medium) form.append("medium", context.medium);
    if (context.strain_type) form.append("strain_type", context.strain_type);
    if (context.week) form.append("week", String(context.week));
    if (settings.provider !== "server") form.append("provider", settings.provider);
    if (settings.model.trim()) form.append("model", settings.model.trim());

    for (const photo of photos) {
      const filename = `${photo.angle}-${Date.now()}.jpg`;
      // React Native accepts {uri,name,type} parts; browsers only send real File/Blob parts.
      const needsBlob = Platform.OS === "web" || photo.uri.startsWith("data:") || photo.uri.startsWith("blob:");
      if (needsBlob) {
        const response = await fetch(photo.uri, { signal });
        form.append("images", await response.blob(), filename);
      } else {
        form.append("images", {
          uri: photo.uri,
          name: filename,
          type: "image/jpeg",
        } as unknown as Blob);
      }
    }

    const endpoint = `${normalizeApiEndpoint(settings.apiEndpoint)}/api/analyze-plant`;
    const response = await fetch(endpoint, { method: "POST", body: form, signal });
    if (!response.ok) throw new Error(`Analyse-API antwortet mit HTTP ${response.status}.`);
    const result: unknown = await response.json();
    const analysis = PlantAnalysisResponseSchema.parse(result);
    if (analysis.mode === "fixture") {
      return makeSafeFallback("Der Server hat keine echte Bildanalyse geliefert. Bitte die Provider-Konfiguration prüfen.");
    }
    return applyCutReview(analysis, photos.length);
  }, settings.provider === "local" || settings.provider === "server" ? 315_000 : 150_000);
}

export function safeAnalysisForConnectionFailure(): PlantAnalysis {
  return makeSafeFallback(
    "Der Analyse-Service ist nicht verfügbar oder hat die Anfrage abgelehnt. Es liegt keine verlässlich ausgewertete Bildbeobachtung vor.",
  );
}
