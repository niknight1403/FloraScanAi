function isPrivateIpv4(host: string) {
  const octets = host.split(".").map(Number);
  if (octets.length !== 4 || octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  return octets[0] === 10 ||
    (octets[0] === 192 && octets[1] === 168) ||
    (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31);
}

/** Loopback and emulator-host aliases never leave the device, so plain HTTP stays local there. */
function isLoopbackHost(host: string) {
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "10.0.2.2";
}

export function normalizeApiEndpoint(value: string, allowLocalHttp = typeof __DEV__ !== "undefined" && __DEV__) {
  let parsed: URL;
  try {
    parsed = new URL(value.trim());
  } catch {
    throw new Error("Die API-Adresse muss eine vollständige HTTPS-URL sein.");
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("Zugangsdaten, Query-Parameter und Fragmente sind in der API-Adresse nicht zulässig.");
  }
  if (parsed.protocol === "https:") return parsed.toString().replace(/\/$/, "");

  const host = parsed.hostname.toLowerCase();
  const isLocalHost = isLoopbackHost(host) || host.endsWith(".local");
  if (parsed.protocol === "http:" && isLoopbackHost(host)) {
    return parsed.toString().replace(/\/$/, "");
  }
  if (allowLocalHttp && parsed.protocol === "http:" && (isLocalHost || isPrivateIpv4(host))) {
    return parsed.toString().replace(/\/$/, "");
  }
  throw new Error("Für entfernte API-Server ist HTTPS erforderlich.");
}
