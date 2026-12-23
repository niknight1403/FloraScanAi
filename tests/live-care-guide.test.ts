import { describe, expect, it } from "vitest";
import { CARE_FRESH_MS, VIDEO_ASSIST_MS, careText, createCareFilter, observeCareFrame } from "../lib/live-care-guide";

function frame(patch: "none" | "yellow" | "brown" | "background" = "none") {
  const width = 64, height = 48;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const leaf = x >= 12 && x < 52 && y >= 8 && y < 40;
    const mark = x >= 20 && x < 44 && y >= 22 && y < 24;
    const rgb = leaf ? mark && patch === "yellow" ? [170, 150, 45] :
      mark && patch === "brown" ? [120, 73, 28] : [45, 154, 38] :
      patch === "background" ? [170, 150, 45] : [130, 130, 130];
    data.set([...rgb, 255], (y * width + x) * 4);
  }
  return { width, height, data };
}

describe("local live video observations", () => {
  it.each(["yellow", "brown"] as const)("notices %s color, not a cut location", (patch) => {
    expect(observeCareFrame(frame(patch), "ready")).toBe("color-area");
    expect(careText("color-area")).toContain("kein Schnittgrund");
  });
  it("does not mistake background or plain green for a diagnosis", () => {
    expect(observeCareFrame(frame("background"), "ready")).toBe("no-clear-area");
    expect(observeCareFrame(frame(), "ready")).toBe("no-clear-area");
    expect(careText("no-clear-area")).toContain("Kein Blatt oder Schnittpunkt sicher identifiziert");
  });
  it.each(["dark", "steady", "search", "left", "right", "up", "down", "closer", "back"] as const)("clears observation for %s", hint => {
    expect(observeCareFrame(frame("yellow"), hint)).toBe("unavailable");
  });
  it("rejects malformed or oversized pixels", () => {
    expect(observeCareFrame({ width: 64, height: 48, data: new Uint8Array() }, "ready")).toBe("unavailable");
    expect(observeCareFrame({ width: 129, height: 48, data: new Uint8Array(129*48*4) }, "ready")).toBe("unavailable");
  });
  it("requires two consecutive fresh readings and clears contradictory or unreadable results", () => {
    const f = createCareFilter();
    f.add("color-area", 0);
    expect(f.read(0)).toBe("checking");
    f.add("color-area", 800);
    expect(f.read(800)).toBe("color-area");
    f.add("no-clear-area", 1600);
    expect(f.read(1600)).toBe("checking");
    f.add("no-clear-area", 2400);
    expect(f.read(2400)).toBe("no-clear-area");
    f.add("unavailable", 2500);
    expect(f.read(2500)).toBe("unavailable");
  });
  it("expires observations and cannot use stale evidence as one of two samples", () => {
    const f = createCareFilter();
    f.add("color-area", 0);
    f.add("color-area", 800);
    expect(f.read(800 + CARE_FRESH_MS + 1)).toBe("unavailable");
    f.add("color-area", 800 + CARE_FRESH_MS + 1);
    expect(f.read(800 + CARE_FRESH_MS + 1)).toBe("checking");
    expect(VIDEO_ASSIST_MS).toBe(60_000);
  });
});
