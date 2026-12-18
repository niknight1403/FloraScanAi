import Constants from "expo-constants";
import { PlantAnalysisResponseSchema, makeSafeFallback, type PlantContext, type PlantAnalysis } from "@shared/plant-analysis";
import type { CapturedAngle } from "./journal-store";
import { normalizeApiEndpoint } from "./api-url";

export type AnalysisSettings = {
  apiEndpoint: string;
  provider: "mock" | "local" | "openai" | "gemini" | "openrouter";
  model: string;
};

function getRuntimeApiEndpoint() {
  const extra = Constants.expoConfig?.extra as { apiBaseUrl?: string } | undefined;
  return process.env.EXPO_PUBLIC_API_BASE_URL || extra?.apiBaseUrl || "http://localhost:3000";
}

export const DEFAULT_ANALYSIS_SETTINGS: AnalysisSettings = {
  apiEndpoint: getRuntimeApiEndpoint(),
  provider: "mock",
  model: "gemini-2.5-flash",
};

export async function requestPlantAnalysis(
  photos: CapturedAngle[],
  context: PlantContext,
  settings: AnalysisSettings,
): Promise<PlantAnalysis> {
  const form = new FormData();
  if (context.stage) form.append("stage", context.stage);
  if (context.medium) form.append("medium", context.medium);
  if (context.strain_type) form.append("strain_type", context.strain_type);
  if (context.week) form.append("week", String(context.week));
  form.append("provider", settings.provider);
  if (settings.model.trim()) form.append("model", settings.model.trim());

  for (const photo of photos) {
    const normalized = photo.uri.startsWith("data:")
      ? await (await fetch(photo.uri)).blob()
      : null;
    const filename = `${photo.angle}-${Date.now()}.jpg`;
    if (normalized) {
      form.append("images", normalized, filename);
    } else {
      form.append("images", {
        uri: photo.uri,
        name: filename,
        type: "image/jpeg",
      } as unknown as Blob);
    }
  }

  const endpoint = `${normalizeApiEndpoint(settings.apiEndpoint)}/api/analyze-plant`;
  const response = await fetch(endpoint, { method: "POST", body: form });
  if (!response.ok) throw new Error(`Analyse-API antwortet mit HTTP ${response.status}.`);
  const result: unknown = await response.json();
  return PlantAnalysisResponseSchema.parse(result);
}

export function safeAnalysisForConnectionFailure(): PlantAnalysis {
  return makeSafeFallback(
    "Der Analyse-Service ist nicht erreichbar. Es liegt keine verlässlich ausgewertete Bildbeobachtung vor.",
  );
}
