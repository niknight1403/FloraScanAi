import { decode } from "jpeg-js";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { File } from "expo-file-system";
import { Platform } from "react-native";
import { assessScanFrame } from "./live-scan-guide";
import { isLocalPhotoUri } from "./photo-observation";
import { decodeLocalJpegObservation, jpegBytes } from "./photo-jpeg";

export function discardLocalScanFile(uri: string) {
  // On web Expo returns data/blob references, not native cache file paths.
  if (Platform.OS === "web" || !uri.startsWith("file://")) return;
  try { new File(uri).delete(); } catch { /* The OS may already have cleared its camera cache. */ }
}


export async function inspectLocalScanFrame(frame: { uri: string; width: number; height: number }) {
  const size = frame.height > frame.width ? { height: 112 } : { width: 112 };
  const probe = await manipulateAsync(frame.uri, [{ resize: size }], { format: SaveFormat.JPEG, compress: 0.72, base64: true });
  try {
    if (!probe.base64 || probe.width > 128 || probe.height > 128) throw new Error("Ungültige Bildgröße");
    const { width, height, data } = decode(jpegBytes(probe.base64), { useTArray: true, tolerantDecoding: false, maxResolutionInMP: 1, maxMemoryUsageInMB: 16 });
    return assessScanFrame({ width, height, data });
  } finally {
    if (probe.uri !== frame.uri) discardLocalScanFile(probe.uri);
  }
}

/** Local still-image observation, using a bounded JPEG probe; no network upload. */
export async function inspectLocalPhoto(frame: { uri: string; width: number; height: number }) {
  if (!isLocalPhotoUri(frame.uri) || !Number.isFinite(frame.width) || !Number.isFinite(frame.height) || frame.width < 1 || frame.height < 1) throw new Error('Ungültiges lokales Bild');
  const size = frame.height > frame.width ? { height: 112 } : { width: 112 };
  const probe = await manipulateAsync(frame.uri, [{ resize: size }], { format: SaveFormat.JPEG, compress: 0.72, base64: true });
  try {
    if (!probe.base64 || probe.width > 128 || probe.height > 128) throw new Error('Ungültige Bildgröße');
    return decodeLocalJpegObservation(probe.base64);
  } finally {
    if (probe.uri !== frame.uri) discardLocalScanFile(probe.uri);
  }
}
