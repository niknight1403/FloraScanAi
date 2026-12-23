import { decode } from "jpeg-js";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { File } from "expo-file-system";
import { Platform } from "react-native";
import { assessScanFrame } from "./live-scan-guide";
import { observeCareFrame } from "./live-care-guide";

export function discardLocalScanFile(uri: string) {
  // On web Expo returns data/blob references, not native cache file paths.
  if (Platform.OS === "web" || !uri.startsWith("file://")) return;
  try { new File(uri).delete(); } catch { /* The OS may already have cleared its camera cache. */ }
}

function jpegBytes(base64: string) {
  if (!base64 || base64.length > 64_000 || base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    throw new Error("Ungültiges Vorschaubild");
  }
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  const bytes = new Uint8Array(base64.length / 4 * 3 - padding);
  for (let i = 0, p = 0; i < base64.length; i += 4) {
    const n = (alphabet.indexOf(base64[i]) << 18) | (alphabet.indexOf(base64[i + 1]) << 12)
      | (Math.max(0, alphabet.indexOf(base64[i + 2])) << 6) | Math.max(0, alphabet.indexOf(base64[i + 3]));
    bytes[p++] = n >>> 16;
    if (p < bytes.length) bytes[p++] = n >>> 8;
    if (p < bytes.length) bytes[p++] = n;
  }
  return bytes;
}

export async function inspectLocalScanFrame(frame: { uri: string; width: number; height: number }) {
  const size = frame.height > frame.width ? { height: 112 } : { width: 112 };
  const probe = await manipulateAsync(frame.uri, [{ resize: size }], { format: SaveFormat.JPEG, compress: 0.72, base64: true });
  try {
    if (!probe.base64 || probe.width > 128 || probe.height > 128) throw new Error("Ungültige Bildgröße");
    const { width, height, data } = decode(jpegBytes(probe.base64), { useTArray: true, tolerantDecoding: false, maxResolutionInMP: 1, maxMemoryUsageInMB: 16 });
    const pixels = { width, height, data };
    const framing = assessScanFrame(pixels);
    return { ...framing, care: observeCareFrame(pixels, framing.hint) };
  } finally {
    if (probe.uri !== frame.uri) discardLocalScanFile(probe.uri);
  }
}
