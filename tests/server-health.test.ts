import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, it } from "vitest";
import { checkServerHealth } from "../lib/server-health";

it("checks only the health route and rejects HTTP failures and invalid payloads", async () => {
  const paths: string[] = [];
  const server = createServer((req, res) => {
    paths.push(req.method + " " + req.url);
    res.statusCode = paths.length === 2 ? 503 : 200;
    res.end(JSON.stringify(paths.length === 3 ? { ok: true } : { ok: true, timestamp: Date.now() }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  try {
    const url = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
    await expect(checkServerHealth(url + "/")).resolves.toBe(url);
    await expect(checkServerHealth(url)).rejects.toThrow("health_http_error");
    await expect(checkServerHealth(url)).rejects.toThrow("health_invalid_response");
    expect(paths).toEqual(Array(3).fill("GET /api/health"));
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
