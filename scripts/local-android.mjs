import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { access } from "node:fs/promises";
import { createServer } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";

const exec = promisify(execFile);
const model = process.env.VISION_LOCAL_MODEL?.trim() || "gemma3:4b";
const api = "http://127.0.0.1:3000";
const modelApi = "http://127.0.0.1:11434";
const portSpec = "tcp:3000";
const runAdb = (...args) => exec("adb", args, { timeout: 15_000, windowsHide: true });
let server;
let forwarding = false;
let cleaning;

function stop() {
  cleaning ??= (async () => {
    if (server?.exitCode === null) server.kill();
    if (forwarding) await runAdb("reverse", "--remove", portSpec).catch(() => undefined);
  })();
  return cleaning;
}

async function start() {
  await access(new URL("../dist/index.js", import.meta.url)).catch(() => {
    throw new Error("Backend fehlt: zuerst pnpm build ausführen.");
  });
  const state = await runAdb("get-state").catch(() => null);
  if (state?.stdout.trim() !== "device") throw new Error("Kein eindeutig ausgewähltes, autorisiertes Android-Gerät. ADB-Verbindung prüfen.");

  const modelResponse = await fetch(modelApi + "/api/show", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ model }),
    signal: AbortSignal.timeout(8_000),
    redirect: "error",
  }).catch(() => null);
  if (!modelResponse?.ok) throw new Error("Ollama antwortet lokal nicht oder das Modell ist nicht installiert.");
  const details = await modelResponse.json();
  if (!Array.isArray(details.capabilities) || !details.capabilities.includes("vision")) {
    throw new Error("Das eingerichtete Ollama-Modell meldet keine Bildfähigkeit.");
  }

  // Fail visibly if an existing local service already uses this port.
  const port = createServer();
  port.listen(3000, "127.0.0.1");
  await once(port, "listening");
  await new Promise((resolve) => port.close(resolve));

  if (cleaning) return;
  server = spawn(process.execPath, ["dist/index.js"], {
    cwd: new URL("..", import.meta.url),
    env: { ...process.env, NODE_ENV: "production", PORT: "3000", FLORASCAN_LOCAL_ONLY: "1",
      VISION_PROVIDER: "local", VISION_LOCAL_MODEL: model, VISION_ALLOWED_PROVIDERS: "local",
      VISION_ALLOWED_MODELS_LOCAL: model, ENABLE_LEGACY_STORAGE_PROXY: "false" },
    stdio: "inherit",
  });
  const closed = once(server, "close");
  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (cleaning) return;
    if (server.exitCode !== null) throw new Error("Das Backend wurde vorzeitig beendet.");
    const health = await fetch(api + "/api/health", { signal: AbortSignal.timeout(500), redirect: "error" })
      .then((response) => response.ok ? response.json() : null).catch(() => null);
    if (health?.ok === true && Number.isFinite(health.timestamp)) {
      // Never replace a mapping owned by another app or session.
      await runAdb("reverse", "--no-rebind", portSpec, portSpec).catch(() => {
        throw new Error("USB-Weiterleitung konnte nicht eingerichtet werden. Port 3000 könnte bereits belegt sein.");
      });
      forwarding = true;
      if (cleaning) {
        await runAdb("reverse", "--remove", portSpec).catch(() => undefined);
        return;
      }
      console.log(`FloraScan → Setup → Serveradresse: ${api}`);
      console.log("Anbieter: Standard vom Server. Verbindung prüfen, speichern, anschließend Foto scannen.");
      console.log("Dieses Fenster geöffnet und das Android-Gerät verbunden lassen.");
      const [code] = await closed;
      if (code && !cleaning) throw new Error("Das Backend wurde mit einem Fehler beendet.");
      return;
    }
    await sleep(250);
  }
  throw new Error("FloraScan hat keinen gültigen lokalen Gesundheitsstatus geliefert.");
}

for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => void stop());
try {
  await start();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Einrichtung fehlgeschlagen.");
  process.exitCode = 1;
} finally {
  await stop();
}
