import { expect, it } from "vitest";
import { createScanSession } from "../lib/scan-session";

it("ignores double taps and invalidates outstanding camera work on blur", async () => {
  const session = createScanSession();
  const saved: string[] = [];
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const first = session.run(async current => {
    await pending;
    if (current()) saved.push("stale");
  });
  await session.run(async () => { saved.push("duplicate"); });
  session.invalidate();
  release();
  await first;
  await session.run(async current => { if (current()) saved.push("fresh"); });
  expect(saved).toEqual(["fresh"]);
});

it("allows retry after an exception", async () => {
  const session = createScanSession();
  await expect(session.run(async () => { throw Error("camera"); })).rejects.toThrow("camera");
  let retried = false;
  await session.run(async () => { retried = true; });
  expect(retried).toBe(true);
});
