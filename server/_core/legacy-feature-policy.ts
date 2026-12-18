/** The legacy proxy has no route-level object authorization. Explicit opt-in only. */
export function legacyStorageProxyEnabled(env: Record<string, string | undefined>): boolean {
  return env.ENABLE_LEGACY_STORAGE_PROXY === "true";
}
