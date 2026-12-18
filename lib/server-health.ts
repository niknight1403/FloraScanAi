import { normalizeApiEndpoint } from "./api-url";
import { withRequestTimeout } from "./request-timeout";

export function checkServerHealth(endpoint: string) {
  const url = normalizeApiEndpoint(endpoint);
  return withRequestTimeout(async signal => {
    const response = await fetch(url + "/api/health", {
      signal, credentials: "omit", cache: "no-store",
    });
    if (!response.ok) throw new Error("health_http_error");
    const result = await response.json();
    if (result?.ok !== true || !Number.isFinite(result.timestamp)) {
      throw new Error("health_invalid_response");
    }
    return url;
  }, 8000);
}
