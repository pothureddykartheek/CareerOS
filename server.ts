import "dotenv/config";
import express from "express";
import type { Request, Response, NextFunction } from "express";
import fs from "fs";
import path from "path";
import {
  getConfiguredGeminiModel,
  hasGeminiApiKey,
  verifyGeminiConnectivity,
} from "./server/geminiClient.ts";
import {
  DiscoverUpstreamError,
  DiscoverValidationError,
  generateCareerRecommendations,
  generateSkillGapReport,
  validateRecommendProfileInput,
  validateSkillGapRequest,
} from "./server/discoverService.ts";

const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";
const distIndexPath = path.resolve(process.cwd(), "dist", "index.html");
const isDevMode =
  process.env.CAREEROS_MODE === "development" ||
  (process.env.NODE_ENV !== "production" && !fs.existsSync(distIndexPath));

async function createServer() {
  const app = express();
  app.disable("x-powered-by");

  app.use(express.json({ limit: "1mb" }));

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    next();
  });

  app.get("/api/health", (_req: Request, res: Response) => {
    res.status(200).json({
      status: "ok",
      service: "careeros",
      mode: isDevMode ? "development" : "production",
      cloudRunReady: true,
      gemini: {
        keyConfigured: hasGeminiApiKey(),
        model: getConfiguredGeminiModel(),
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/health/gemini", async (_req: Request, res: Response) => {
    try {
      const result = await verifyGeminiConnectivity();
      if (!result.ok) {
        const status =
          result.errorCode === "RESOURCE_EXHAUSTED"
            ? 429
            : result.errorCode === "MODEL_NOT_FOUND"
              ? 404
              : 500;
        res.status(status).json(result);
        return;
      }

      res.status(200).json(result);
    } catch {
      res.status(500).json({
        ok: false,
        model: getConfiguredGeminiModel(),
        latencyMs: 0,
        errorCode: "INTERNAL_ERROR",
        errorMessage: "Unexpected server error while verifying Gemini connectivity.",
      });
    }
  });

  app.post("/api/discover/recommend", async (req: Request, res: Response) => {
    try {
      const validatedProfile = validateRecommendProfileInput(req.body);
      const result = await generateCareerRecommendations(validatedProfile);
      res.status(200).json(result);
    } catch (err) {
      if (err instanceof DiscoverValidationError) {
        res.status(400).json({
          errorCode: "VALIDATION_ERROR",
          error: err.message,
          details: err.details,
        });
        return;
      }
      if (err instanceof DiscoverUpstreamError) {
        res.status(err.statusCode).json({
          errorCode: err.code,
          error: err.message,
        });
        return;
      }
      console.error("[/api/discover/recommend] Unexpected error:", err instanceof Error ? err.message : "Unknown error");
      res.status(500).json({
        errorCode: "INTERNAL_ERROR",
        error: "Unexpected server error while generating recommendations.",
      });
    }
  });

  app.post("/api/discover/skill-gaps", async (req: Request, res: Response) => {
    try {
      const { profile, careerId } = validateSkillGapRequest(req.body);
      const result = await generateSkillGapReport(profile, careerId);
      res.status(200).json(result);
    } catch (err) {
      if (err instanceof DiscoverValidationError) {
        res.status(400).json({
          errorCode: "VALIDATION_ERROR",
          error: err.message,
          details: err.details,
        });
        return;
      }
      if (err instanceof DiscoverUpstreamError) {
        res.status(err.statusCode).json({
          errorCode: err.code,
          error: err.message,
        });
        return;
      }
      console.error("[/api/discover/skill-gaps] Unexpected error:", err instanceof Error ? err.message : "Unknown error");
      res.status(500).json({
        errorCode: "INTERNAL_ERROR",
        error: "Unexpected server error while running skill-gap diagnostics.",
      });
    }
  });

  // Catch-all for any unmatched /api or /api/* route before Vite or static SPA fallback.
  app.use("/api", (req: Request, res: Response) => {
    res.status(404).json({
      errorCode: "API_NOT_FOUND",
      error: `API route not found: ${req.method} ${req.originalUrl}`,
    });
  });

  // Ensure API errors (such as malformed JSON body or payload limits from express.json)
  // always return structured JSON rather than Express's default HTML error page.
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }

    const errObj = err as { status?: number; statusCode?: number; type?: string; message?: string };
    const isJsonSyntaxError =
      err instanceof SyntaxError &&
      (errObj.type === "entity.parse.failed" || errObj.status === 400);
    const isPayloadTooLarge =
      errObj.type === "entity.too.large" || errObj.status === 413 || errObj.statusCode === 413;

    if (req.path === "/api" || req.path.startsWith("/api/") || isJsonSyntaxError || isPayloadTooLarge) {
      if (isJsonSyntaxError) {
        res.status(400).json({
          errorCode: "INVALID_JSON",
          error: "Request body contains invalid JSON.",
        });
        return;
      }
      if (isPayloadTooLarge) {
        res.status(413).json({
          errorCode: "PAYLOAD_TOO_LARGE",
          error: "Request payload exceeds the 1MB limit.",
        });
        return;
      }

      const status =
        typeof errObj.status === "number" && errObj.status >= 400 && errObj.status < 500
          ? errObj.status
          : 500;
      res.status(status).json({
        errorCode: "INTERNAL_ERROR",
        error: "Unexpected server error.",
      });
      return;
    }

    next(err);
  });

  if (isDevMode) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.path === "/api" || req.path.startsWith("/api/")) {
        res.status(404).json({
          errorCode: "API_NOT_FOUND",
          error: "API route not found.",
        });
        return;
      }
      vite.middlewares(req, res, next);
    });
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    const indexHtmlPath = path.join(distDir, "index.html");

    if (!fs.existsSync(indexHtmlPath)) {
      console.error("Production build missing: run `npm run build` before `npm start`.");
    }

    app.use(express.static(distDir));
    app.get("*", (req: Request, res: Response) => {
      if (req.path === "/api" || req.path.startsWith("/api/")) {
        res.status(404).json({
          errorCode: "API_NOT_FOUND",
          error: "API route not found.",
        });
        return;
      }
      res.sendFile(indexHtmlPath);
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`CareerOS server listening on http://${HOST}:${PORT} (${isDevMode ? "dev" : "prod"})`);
  });
}

createServer().catch((err) => {
  console.error("Failed to start CareerOS server:", err instanceof Error ? err.message : "Unknown error");
  process.exit(1);
});
