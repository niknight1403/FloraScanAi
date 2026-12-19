import { describe, expect, it } from "vitest";
import { assessScanFrame, createHintFilter, GUIDED_SCAN_MS } from "../lib/live-scan-guide";

function frame(rect?: [number, number, number, number], dark = false, textured = true) {
  const width = 100, height = 80;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const has = rect && x >= rect[0] && y >= rect[1] && x < rect[2] && y < rect[3];
    const g = textured && (x + y) % 2 === 0 ? 138 : 205;
    const bg = dark ? 18 : 145;
    data.set(has ? [42, g, 43, 255] : [bg, bg, bg, 255], (y * width + x) * 4);
  }
  return { width, height, data };
}

describe("live scan framing", () => {
  it.each([
    [[0, 25, 34, 55], "left"],
    [[65, 25, 100, 55], "right"],
    [[30, 0, 70, 24], "up"],
    [[30, 56, 70, 80], "down"],
    [[41, 32, 59, 48], "closer"],
    [[0, 0, 100, 80], "back"],
    [[24, 21, 76, 59], "ready"],
  ] as const)("uses frame data for %s → %s", (box, expected) => {
    const result = assessScanFrame(frame([...box]));
    expect(result.hint).toBe(expected);
    expect(result.quality > 0).toBe(expected === "ready");
  });
  it("avoids guessing from dark, empty or invalid frames", () => {
    expect(assessScanFrame(frame()).hint).toBe("search");
    expect(assessScanFrame(frame(undefined, true)).hint).toBe("dark");
    expect(assessScanFrame({ width: 100, height: 80, data: new Uint8Array() }).hint).toBe("search");
    expect(assessScanFrame(frame([15, 15, 85, 65], false, false)).hint).toBe("steady");
  });
  it("filters single-frame changes and uses a ten-second session", () => {
    const filter = createHintFilter();
    expect(filter("right")).toBe("right");
    expect(filter("ready")).toBe("right");
    expect(filter("ready")).toBe("ready");
    expect(filter("left")).toBe("ready");
    expect(filter("ready")).toBe("ready");
    expect(GUIDED_SCAN_MS).toBe(10_000);
  });
});
