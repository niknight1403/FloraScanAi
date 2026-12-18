import AsyncStorage from "@react-native-async-storage/async-storage";
import { DEFAULT_ANALYSIS_SETTINGS, type AnalysisSettings } from "./plant-analysis-api";
import { normalizeApiEndpoint } from "./api-url";

const SETTINGS_KEY = "florascan.settings.v1";
const PROVIDERS = new Set<AnalysisSettings["provider"]>(["server", "mock", "local", "openai", "gemini", "openrouter"]);

export async function loadAnalysisSettings(): Promise<AnalysisSettings> {
  const raw = await AsyncStorage.getItem(SETTINGS_KEY);
  if (!raw) return DEFAULT_ANALYSIS_SETTINGS;
  try {
    const value = JSON.parse(raw) as Omit<Partial<AnalysisSettings>, "provider"> & { provider?: string };
    const provider = value.provider === "mock"
      ? DEFAULT_ANALYSIS_SETTINGS.provider
      : value.provider && PROVIDERS.has(value.provider as AnalysisSettings["provider"])
        ? value.provider as AnalysisSettings["provider"]
        : DEFAULT_ANALYSIS_SETTINGS.provider;
    return {
      apiEndpoint: typeof value.apiEndpoint === "string" ? value.apiEndpoint : DEFAULT_ANALYSIS_SETTINGS.apiEndpoint,
      provider,
      model: value.provider === "mock"
        ? DEFAULT_ANALYSIS_SETTINGS.model
        : typeof value.model === "string" ? value.model : DEFAULT_ANALYSIS_SETTINGS.model,
    };
  } catch {
    return DEFAULT_ANALYSIS_SETTINGS;
  }
}

export async function saveAnalysisSettings(settings: AnalysisSettings) {
  const apiEndpoint = normalizeApiEndpoint(settings.apiEndpoint);
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...settings, apiEndpoint }));
}
