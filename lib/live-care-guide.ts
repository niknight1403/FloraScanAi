import type { ScanFrame, ScanHint } from "./live-scan-guide";

export type CareObservation = "unavailable" | "checking" | "color-area" | "no-clear-area";
export const VIDEO_ASSIST_MS = 60_000;
export const CARE_FRESH_MS = 2_500;

// Conservative pixel observations, not plant segmentation, diagnosis or cut localization.
// Restrict candidate colors to the interior of a visible green neighborhood.
export function observeCareFrame({ width: w, height: h, data }: ScanFrame, hint: ScanHint): CareObservation {
  if (hint !== "ready" || !Number.isInteger(w) || !Number.isInteger(h)
      || w < 8 || h < 8 || w > 128 || h > 128 || data.length !== w * h * 4) return "unavailable";
  const green = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    return g >= 45 && g - r >= 8 && g - b >= 10 && g >= r * 1.09 && g >= b * 1.13;
  };
  let candidates = 0, vegetation = 0;
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      if (green(x,y)) { vegetation++; continue; }
      const i = (y * w + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const yellow = r >= 105 && g >= 80 && r >= g * 0.91 && r <= g * 1.65 && Math.min(r,g) - b >= 35;
      const brown = r >= 65 && r <= 180 && r >= g * 1.25 && g >= b * 1.20 && r - b >= 35;
      if (!yellow && !brown) continue;
      // Require opposing green edges, reducing background false positives.
      const left = green(x-1,y) || green(x-2,y);
      const right = green(x+1,y) || green(x+2,y);
      const top = green(x,y-1) || green(x,y-2);
      const bottom = green(x,y+1) || green(x,y+2);
      if ((left && right) || (top && bottom)) candidates++;
    }
  }
  if (vegetation < w * h * .04) return "unavailable";
  return candidates >= Math.max(12, Math.ceil(vegetation * .025)) ? "color-area" : "no-clear-area";
}

export function careText(observation: CareObservation): string {
  switch (observation) {
    case "color-area": return "Gelblich/bräunliche Bildbereiche sichtbar. Blatt im Detail prüfen. Farbe allein ist kein Schnittgrund.";
    case "no-clear-area": return "Keine auffällige Farbfläche in dieser Stichprobe. Kein Blatt oder Schnittpunkt sicher identifiziert.";
    case "checking": return "Bildhinweise werden abgeglichen. Nicht auf Verdacht schneiden.";
    default: return "Keine verlässliche Sichtprüfung. Erst ruhiges, helles Detailbild aufnehmen.";
  }
}

// Never retain a favorable or alarming observation during motion, failure or stale samples.
export function createCareFilter() {
  let pending: CareObservation = "unavailable";
  let last: CareObservation = "unavailable";
  let count = 0;
  let sampledAt = -Infinity;
  return {
    add(next: CareObservation, now: number): void {
      if (!Number.isFinite(now) || now < sampledAt || now - sampledAt > CARE_FRESH_MS || next === "unavailable") {
        pending = "unavailable"; last = "unavailable"; count = 0;
      }
      if (!Number.isFinite(now) || now < sampledAt) return;
      sampledAt = now;
      if (next === "unavailable" || next === "checking") {
        pending = "unavailable"; last = "unavailable"; count = 0; return;
      }
      if (pending !== next) { pending = next; count = 1; last = "checking"; }
      else { count++; if (count >= 2) last = next; }
    },
    read(now: number): CareObservation {
      return !Number.isFinite(now) || now < sampledAt || now - sampledAt > CARE_FRESH_MS ? "unavailable" : last;
    },
  };
}
