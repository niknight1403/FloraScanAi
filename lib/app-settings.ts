import AsyncStorage from "@react-native-async-storage/async-storage";
import { DEFAULT_ANALYSIS_SETTINGS, type AnalysisSettings } from "./plant-analysis-api";

const SETTINGS_KEY = "florascan.settings.v1";
const PROVIDERS = new Set<AnalysisSettings["provider"]>(["mock", "local", "openai", "gemini", "openrouter"]);

export async function loadAnalysisSettings(): Promise<AnalysisSettings> {
  const raw = await AsyncStorage.getItem(SETTINGS_KEY);
  if (!raw) return DEFAULT_ANALYSIS_SETTINGS;
  try {
    const value = JSON.parse(raw) as Partial<AnalysisSettings>;
    return {
      apiEndpoint: typeof value.apiEndpoint === "string" ? value.apiEndpoint : DEFAULT_ANALYSIS_SETTINGS.apiEndpoint,
      provider: value.provider && PROVIDERS.has(value.provider) ? value.provider : "mock",
      model: typeof value.model === "string" ? value.model : DEFAULT_ANALYSIS_SETTINGS.model,
    };
  } catch {
    return DEFAULT_ANALYSIS_SETTINGS;
  }
}

export async function saveAnalysisSettings(settings: AnalysisSettings) {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}
