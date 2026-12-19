export type ScanHint = "search" | "dark" | "left" | "right" | "up" | "down" | "closer" | "back" | "steady" | "ready";
export type ScanFrame = { width: number; height: number; data: Uint8Array };
export const GUIDED_SCAN_MS = 10_000;
export const GUIDED_SAMPLE_MS = 800;

/** Color-based framing aid, not plant classification or a distance measurement. */
export function assessScanFrame({width: w, height: h, data}: ScanFrame): { hint: ScanHint; quality: number } {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 8 || h < 8 || w > 128 || h > 128 || data.length !== w * h * 4) {
    return { hint: "search", quality: 0 };
  }
  const xs = new Uint16Array(w);
  const ys = new Uint16Array(h);
  let green = 0, light = 0, edges = 0, edgeEnergy = 0;
  const lum = (i: number) => (data[i] * 2 + data[i + 1] * 5 + data[i + 2]) / 8;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const l = lum(i);
      light += l;
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      if (g < 45 || g - r < 8 || g - b < 10 || g < r * 1.09 || g < b * 1.13) continue;
      green++;
      xs[x]++;
      ys[y]++;
      if (x + 1 < w && y + 1 < h) {
        const response = Math.abs(l - lum(i + 4)) + Math.abs(l - lum(i + w * 4));
        edgeEnergy += Math.min(response, 120);
        edges++;
      }
    }
  }
  const pct = green / (w * h);
  const result = (hint: ScanHint) => ({ hint, quality: 0 });
  if (light / (w * h) < 31) return result("dark");
  if (pct < 0.018) return result("search");
  const quantile = (bins: Uint16Array, q: number) => {
    let count = 0;
    for (let i = 0; i < bins.length; i++) {
      count += bins[i];
      if (count >= green * q) return (i + 0.5) / bins.length;
    }
    return 1;
  };
  const [l, r, t, b] = [quantile(xs, 0.04), quantile(xs, 0.96), quantile(ys, 0.04), quantile(ys, 0.96)];
  const dx = (l + r) / 2 - 0.5;
  const dy = (t + b) / 2 - 0.5;
  if (Math.max(Math.abs(dx), Math.abs(dy)) > 0.15) {
    return result(Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
  }
  const extent = Math.max(r - l, b - t);
  if (extent > 0.84 || pct > 0.68) return result("back");
  if (extent < 0.31 || pct < 0.045) return result("closer");
  const detail = edgeEnergy / Math.max(edges, 1);
  if (detail < 4) return result("steady");
  return { hint: "ready", quality: Math.min(1, detail / 45) * 0.6 + (1 - 2 * (Math.abs(dx) + Math.abs(dy))) * 0.4 };
}

/** Do not bounce between arrows after just one contradictory frame. */
export function createHintFilter() {
  let visible: ScanHint = "search";
  let pending: ScanHint | undefined;
  return (next: ScanHint) => {
    if (next === visible) pending = undefined;
    else if (pending === next || visible === "search") {
      visible = next;
      pending = undefined;
    } else pending = next;
    return visible;
  };
}
