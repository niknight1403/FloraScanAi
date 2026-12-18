/** Run against a local Ollama instance. Never send the filename or expected result to the model. */
import express from "express";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { registerPlantAnalysisRoutes, detectImageMime } from "../server/plant-analysis/routes";
import { PlantAnalysisResponseSchema, PlantSexEstimateSchema } from "../shared/plant-analysis";

async function main() {
  const cases = process.argv.slice(2);
  if (!cases.length || cases.length % 2) {
    throw new Error("Aufruf: pnpm exec tsx scripts/check-local-vision.ts female foto.jpg male foto2.jpg");
  }
  process.env.VISION_PROVIDER = "local";
  const app = express();
  registerPlantAnalysisRoutes(app);
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Kein lokaler Port");
    for (let i = 0; i < cases.length; i += 2) {
      const expected = PlantSexEstimateSchema.parse(cases[i]);
      const bytes = await readFile(cases[i + 1]!);
      const type = detectImageMime(bytes);
      if (!type) throw new Error("JPEG, PNG oder WebP erforderlich");
      const form = new FormData();
      form.append("provider", "local");
      form.append("images", new Blob([new Uint8Array(bytes)], { type }), "image");
      const start = Date.now();
      const response = await fetch(`http://127.0.0.1:${address.port}/api/analyze-plant`, {
        method: "POST", body: form, redirect: "error", signal: AbortSignal.timeout(320_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const result = PlantAnalysisResponseSchema.parse(await response.json());
      const passed = result.mode === "live" && result.plant_identification === "cannabis" &&
        result.plant_sex_estimate === expected && result.actionable_recommendations.length > 0;
      console.log(JSON.stringify({ case: i / 2 + 1, elapsedMs: Date.now() - start, expected,
        mode: result.mode, observed: result.plant_sex_estimate, evidence: result.sex_evidence,
        actions: result.actionable_recommendations.map(item => item.type), passed }));
      if (!passed) process.exitCode = 1;
    }
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : "Prüfung fehlgeschlagen");
  process.exitCode = 1;
});
