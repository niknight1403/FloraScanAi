/** Provider destinations are operator-controlled, but must not send credentials over HTTP. */
export function normalizeProviderBaseUrl(value: string): string {
  const parsed = new URL(value.trim());
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("invalid_vision_base_url");
  }
  return parsed.toString().replace(/\/+$/, "");
}
