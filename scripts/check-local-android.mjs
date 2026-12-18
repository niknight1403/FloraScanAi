// Integration test: real FloraScan HTTP server, test doubles for attached ADB and Ollama.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const dir = await mkdtemp(join(tmpdir(), "florascan-usb-"));
const logFile = join(dir, "adb.log");
const mock = createServer((req, res) => {
  assert.equal(req.method, "POST");
  assert.equal(req.url, "/api/show");
  req.resume();
  res.setHeader("Content-Type", "application/json");
  res.end('{"capabilities":["vision"]}');
});
let app;
let ended;
try {
  await writeFile(join(dir, "adb"), `#!/bin/sh
printf '%s\n' "$*" >> "$FLORA_TEST_ADB_LOG"
if [ "$1" = "get-state" ]; then echo device; fi
`, { mode: 0o700 });
  mock.listen(11434, "127.0.0.1");
  await once(mock, "listening");
  app = spawn(process.execPath, ["scripts/local-android.mjs"], {
    env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, FLORA_TEST_ADB_LOG: logFile },
    stdio: ["ignore", "pipe", "pipe"],
  });
  ended = once(app, "close");
  let output = "";
  for (const stream of [app.stdout, app.stderr]) stream.on("data", (chunk) => { output += chunk; });
  for (let attempt = 0; attempt < 100 && !output.includes("Serveradresse:"); attempt += 1) {
    if (app.exitCode !== null) throw new Error(output);
    await sleep(100);
  }
  assert.match(output, /Serveradresse: http:\/\/127\.0\.0\.1:3000/);
  const response = await fetch("http://127.0.0.1:3000/api/health", { signal: AbortSignal.timeout(2000) });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ok, true);
  const sockets = await readFile("/proc/net/tcp", "utf8");
  const bound = sockets.split("\n").filter((line) => /:0BB8\s+[0-9A-F]+:[0-9A-F]+\s+0A\s/.test(line));
  assert.equal(bound.length, 1);
  assert.match(bound[0], /0100007F:0BB8/);
  app.kill("SIGTERM");
  const [code] = await ended;
  assert.equal(code, 0);
  assert.deepEqual((await readFile(logFile, "utf8")).trim().split("\n"), [
    "get-state", "reverse --no-rebind tcp:3000 tcp:3000", "reverse --remove tcp:3000",
  ]);
  console.log("PASS real loopback backend, health response and USB forwarding lifecycle (ADB/Ollama doubles).");
} finally {
  if (app?.exitCode === null) {
    app.kill("SIGTERM");
    await ended;
  }
  mock.closeAllConnections();
  await new Promise((resolve) => mock.close(resolve));
  await rm(dir, { recursive: true, force: true });
}
