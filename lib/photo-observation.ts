import type { ScanFrame } from "./live-scan-guide";

export type PhotoObservation = {
  quality: "usable" | "dark" | "bright" | "low_detail" | "insufficient_color" | "invalid";
  greenPercent: number | null;
  yellowPercent: number | null;
  brownPercent: number | null;
  findings: string[];
  nextSteps: string[];
};

const unavailable = (quality: PhotoObservation['quality'], finding: string, next: string): PhotoObservation => ({
  quality, greenPercent: null, yellowPercent: null, brownPercent: null,
  findings: [finding], nextSteps: [next],
});

/** Reject network-backed images before attempting a local decode. */
export function isLocalPhotoUri(uri: string): boolean {
  return /^(file:\/\/|content:\/\/|blob:|data:image\/(?:jpeg|png|webp);base64,)/i.test(uri);
}

/** Describes visible colors in a bounded preview, not plant anatomy or diagnosis. */
export function observePhoto({width: w, height: h, data}: ScanFrame): PhotoObservation {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 8 || h < 8 || w > 128 || h > 128 || data.length !== w * h * 4) {
    return unavailable('invalid', 'Das Bild konnte nicht verlässlich gelesen werden.', 'Wähle ein scharfes Foto erneut aus.');
  }
  let light = 0, dark = 0, bright = 0, detail = 0, edges = 0, green = 0, yellow = 0, brown = 0;
  const luminance = (i: number) => (data[i] * 2 + data[i + 1] * 5 + data[i + 2]) / 8;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const l = luminance(i);
      light += l;
      if (l < 30) dark++;
      if (l > 240) bright++;
      if (x + 1 < w && y + 1 < h) {
        detail += Math.abs(l - luminance(i + 4)) + Math.abs(l - luminance(i + w * 4));
        edges += 2;
      }
      const r = data[i], g = data[i+1], b = data[i+2];
      if (g >= 45 && g-r >= 8 && g-b >= 10 && g >= r*1.09 && g >= b*1.13) green++;
      else if (r >= 80 && g >= 70 && g >= r*0.72 && r + 8 >= g && Math.min(r,g)-b >= 24) yellow++;
      else if (r >= 35 && r <= 185 && r-g >= 12 && g-b >= 8 && r > b*1.3) brown++;
    }
  }
  const total = w*h;
  if (light/total < 42 || dark/total > 0.65) return unavailable('dark', 'Die Aufnahme ist zu dunkel für einen belastbaren Farbvergleich.', 'Fotografiere erneut bei gleichmäßigem, neutralem Licht.');
  if (light/total > 228 || bright/total > 0.65) return unavailable('bright', 'Die Aufnahme ist sehr hell oder überbelichtet.', 'Vermeide direkten Blitz und helle Reflexe; wiederhole das Foto.');
  if (detail/Math.max(1, edges) < 3) return unavailable('low_detail', 'Die Vorschau enthält zu wenig sichtbare Details.', 'Nimm eine ruhige, scharfe Nahaufnahme auf.');
  if (green/total < 0.025) return unavailable('insufficient_color', 'Es sind zu wenige klar grün gefärbte Bildbereiche erkennbar.', 'Fotografiere die Pflanze vor einem ruhigen neutralen Hintergrund.');
  const percent = (n: number) => Math.round(n/total*100);
  const findings = ['Grüne Bildbereiche sind erkennbar.'];
  if (yellow/total >= 0.02) findings.push('Gelbliche Bildbereiche sind sichtbar; sie können auch vom Licht oder Hintergrund stammen.');
  if (brown/total >= 0.02) findings.push('Bräunliche Bildbereiche sind sichtbar; ihre Ursache ist aus dem Foto nicht feststellbar.');
  if (yellow/total < 0.02 && brown/total < 0.02) findings.push('Keine größeren gelblichen oder bräunlichen Bildbereiche nach dieser Farbmessung erkannt.');
  return { quality:'usable', greenPercent:percent(green), yellowPercent:percent(yellow), brownPercent:percent(brown), findings,
    nextSteps:['Vergleiche dieselbe Stelle unter vergleichbarem Licht mit einem späteren Foto.', 'Dokumentiere auffällige Stellen zusätzlich als scharfe Nahaufnahme. Bei anhaltenden Auffälligkeiten fachkundig prüfen lassen.'] };
}
