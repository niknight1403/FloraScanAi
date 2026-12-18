import type { Express, NextFunction, Request, Response } from "express";
import multer from "multer";
import { AnalyzePlantRequestSchema, type PlantContext } from "@shared/plant-analysis";
import { analyzePlantWithVision, type VisionImage } from "./vision-adapter";
import { resolveVisionPolicy } from "./vision-policy";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_IMAGES = 3;
const RATE_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 8;
const MAX_RATE_LIMIT_KEYS = 10_000;
const MAX_CONCURRENT_ANALYSES = 4;
const SUPPORTED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
type MemoryImageFile = Express.Multer.File;

export function detectImageMime(bytes: Uint8Array): VisionImage["mimeType"] | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    Buffer.from(bytes.slice(0, 4)).toString("ascii") === "RIFF" &&
    Buffer.from(bytes.slice(8, 12)).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

const rateWindows = new Map<string, { startedAt: number; count: number }>();
let lastRateSweepAt = 0;
let activeAnalyses = 0;

export function createRateLimitMiddleware(
  limit = MAX_REQUESTS_PER_WINDOW,
  windowMs = RATE_WINDOW_MS,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (now - lastRateSweepAt >= windowMs) {
      for (const [key, entry] of rateWindows) {
        if (now - entry.startedAt >= windowMs) rateWindows.delete(key);
      }
      lastRateSweepAt = now;
    }

    const key = req.ip || req.socket.remoteAddress || "unknown";
    const current = rateWindows.get(key);
    if (!current || now - current.startedAt >= windowMs) {
      if (!current && rateWindows.size >= MAX_RATE_LIMIT_KEYS) {
        res.setHeader("Retry-After", String(Math.ceil(windowMs / 1000)));
        res.status(503).json({ error: "rate_limit_capacity" });
        return;
      }
      rateWindows.set(key, { startedAt: now, count: 1 });
      next();
      return;
    }
    if (current.count >= limit) {
      const retryAfter = Math.max(1, Math.ceil((windowMs - (now - current.startedAt)) / 1000));
      res.setHeader("Retry-After", String(retryAfter));
      res.status(429).json({ error: "rate_limit", retry_after_seconds: retryAfter });
      return;
    }
    current.count += 1;
    next();
  };
}

function contextFromForm(body: Record<string, unknown>) {
  const get = (key: string) => typeof body[key] === "string" && body[key] !== "" ? body[key] : undefined;
  const weekRaw = get("week");
  return AnalyzePlantRequestSchema.safeParse({
    stage: get("stage"),
    medium: get("medium"),
    strain_type: get("strain_type"),
    week: weekRaw === undefined ? undefined : Number(weekRaw),
    provider: get("provider"),
    model: get("model"),
  });
}

function sendUploadError(error: unknown, res: Response) {
  if (error instanceof multer.MulterError) {
    const status = error.code === "LIMIT_FILE_SIZE" || error.code === "LIMIT_FILE_COUNT" ? 413 : 400;
    res.status(status).json({ error: error.code === "LIMIT_FILE_SIZE" ? "image_too_large" : "upload_limit" });
    return;
  }
  if (error instanceof Error && error.message === "UNSUPPORTED_MIME") {
    res.status(415).json({ error: "unsupported_mime", supported: [...SUPPORTED_MIME] });
    return;
  }
  res.status(400).json({ error: "invalid_multipart" });
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: MAX_IMAGES, fields: 10, parts: 16 },
  fileFilter: (_req, file, callback) => {
    if (!SUPPORTED_MIME.has(file.mimetype.toLowerCase())) {
      callback(new Error("UNSUPPORTED_MIME"));
      return;
    }
    callback(null, true);
  },
}).array("images", MAX_IMAGES);

export function registerPlantAnalysisRoutes(app: Express) {
  app.post("/api/analyze-plant", createRateLimitMiddleware(), (req, res) => {
    if (activeAnalyses >= MAX_CONCURRENT_ANALYSES) {
      res.setHeader("Retry-After", "2");
      res.status(503).json({ error: "analysis_capacity" });
      return;
    }
    activeAnalyses += 1;

    upload(req, res, async (uploadError) => {
      try {
        if (uploadError) {
          sendUploadError(uploadError, res);
          return;
        }

        const files = (req.files ?? []) as MemoryImageFile[];
        if (files.length < 1 || files.length > MAX_IMAGES) {
          res.status(400).json({ error: "images_required", max_images: MAX_IMAGES });
          return;
        }

        const parsed = contextFromForm(req.body as Record<string, unknown>);
        if (!parsed.success) {
          res.status(400).json({ error: "invalid_context", issues: parsed.error.issues.map(({ path, code }) => ({ path, code })) });
          return;
        }

        const images: VisionImage[] = [];
        for (const file of files) {
          const detected = detectImageMime(file.buffer);
          if (!detected || detected !== file.mimetype.toLowerCase()) {
            res.status(415).json({ error: "invalid_image_signature" });
            return;
          }
          images.push({ mimeType: detected, bytes: file.buffer });
        }

        const { provider, model, ...context } = parsed.data;
        const policy = resolveVisionPolicy(provider, model, process.env);
        if (!policy.allowed) {
          res.setHeader("Cache-Control", "no-store");
          res.status(403).json({ error: policy.reason });
          return;
        }
        const analysis = await analyzePlantWithVision(
          images,
          context as PlantContext,
          policy.provider,
          policy.model,
        );
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("X-Analysis-Mode", analysis.mode);
        res.status(200).json(analysis);
      } catch {
        if (!res.headersSent) res.status(500).json({ error: "analysis_failed" });
      } finally {
        activeAnalyses = Math.max(0, activeAnalyses - 1);
      }
    });
  });
}
