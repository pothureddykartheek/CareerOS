import { GoogleGenAI, ThinkingLevel } from "@google/genai";

export const DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen";

export interface GeminiVerificationResult {
  ok: boolean;
  model: string;
  latencyMs: number;
  responsePreview?: string;
  errorCode?: string;
  errorMessage?: string;
}

export function getConfiguredGeminiModel(): string {
  const configured = process.env.GEMINI_MODEL?.trim();
  return configured && configured.length > 0 ? configured : DEFAULT_GEMINI_MODEL;
}

export function hasGeminiApiKey(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key.length > 0 && key !== "MY_GEMINI_API_KEY");
}

export function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function sanitizeErrorMessage(err: unknown): { code: string; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const statusMatch = raw.match(/\b(400|401|403|404|429|500|502|503)\b/);
  const code = statusMatch ? `HTTP_${statusMatch[1]}` : "GEMINI_REQUEST_FAILED";

  if (raw.includes("GEMINI_API_KEY is not configured")) {
    return {
      code: "MISSING_API_KEY",
      message: "Server GEMINI_API_KEY is missing. Configure it in Settings > Secrets.",
    };
  }
  if (raw.includes("API_KEY_INVALID") || raw.includes("400") && raw.toLowerCase().includes("api key")) {
    return {
      code: "API_KEY_INVALID",
      message: "Server Gemini API key was rejected. Verify GEMINI_API_KEY in Settings > Secrets.",
    };
  }
  if (raw.includes("PERMISSION_DENIED") || raw.includes("403")) {
    return {
      code: "PERMISSION_DENIED",
      message: "Gemini API access denied. Check API key permissions in Settings > Secrets.",
    };
  }
  if (raw.includes("NOT_FOUND") || raw.includes("404")) {
    return {
      code: "MODEL_NOT_FOUND",
      message: `Requested Gemini model '${getConfiguredGeminiModel()}' was not found or is unsupported.`,
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return {
      code: "RESOURCE_EXHAUSTED",
      message: "Gemini API quota exceeded (429). Retry shortly or check billing quota.",
    };
  }
  if (raw.includes("UNAVAILABLE") || raw.includes("503")) {
    return {
      code: "SERVICE_UNAVAILABLE",
      message: "Gemini API is temporarily unavailable (503). Retry in a moment.",
    };
  }

  return {
    code,
    message: "Unable to complete Gemini API verification request.",
  };
}

function isTransientError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return raw.includes("503") || raw.includes("UNAVAILABLE") || raw.includes("429");
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function verifyGeminiConnectivity(): Promise<GeminiVerificationResult> {
  const model = getConfiguredGeminiModel();
  const startedAt = Date.now();

  if (!hasGeminiApiKey()) {
    return {
      ok: false,
      model,
      latencyMs: Date.now() - startedAt,
      errorCode: "MISSING_API_KEY",
      errorMessage: "Server GEMINI_API_KEY is not configured.",
    };
  }

  const ai = createGeminiClient();
  const maxAttempts = 3;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: "Respond with exactly one word: READY",
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const text = (response.text ?? "").trim();
      return {
        ok: text.length > 0,
        model,
        latencyMs: Date.now() - startedAt,
        responsePreview: text.slice(0, 40),
      };
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts && isTransientError(err)) {
        await sleep(400 * attempt);
        continue;
      }
      break;
    }
  }

  const sanitized = sanitizeErrorMessage(lastError);
  console.error(`[Gemini check failed] model=${model} code=${sanitized.code}`);
  return {
    ok: false,
    model,
    latencyMs: Date.now() - startedAt,
    errorCode: sanitized.code,
    errorMessage: sanitized.message,
  };
}
