import { ThinkingLevel, Type } from "@google/genai";
import { CAREER_CATALOG, CAREER_DOMAIN_LABELS } from "../src/data/careerCatalog.ts";
import type { CareerRecommendation, StudentProfile } from "../src/domain/types.ts";
import {
  createGeminiClient,
  getConfiguredGeminiModel,
  hasGeminiApiKey,
} from "./geminiClient.ts";

export interface RecommendResponsePayload {
  methodologyNote: string;
  recommendations: CareerRecommendation[];
  model: string;
  generatedAt: string;
}

export class DiscoverValidationError extends Error {
  readonly details: string[];
  constructor(message: string, details: string[]) {
    super(message);
    this.name = "DiscoverValidationError";
    this.details = details;
  }
}

export class DiscoverUpstreamError extends Error {
  readonly statusCode: number;
  readonly code: string;
  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = "DiscoverUpstreamError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

const VALID_CAREER_IDS = new Set(CAREER_CATALOG.map((c) => c.id));

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function validateRecommendProfileInput(body: unknown): StudentProfile {
  const details: string[] = [];

  if (!isPlainObject(body)) {
    throw new DiscoverValidationError("Request body must be a JSON object.", [
      "Expected `{ profile: StudentProfile }` or a `StudentProfile` object.",
    ]);
  }

  const candidate = isPlainObject(body.profile) ? body.profile : body;

  const identity = isPlainObject(candidate.identity) ? candidate.identity : null;
  if (!identity) {
    details.push("Missing student `identity` object.");
  } else {
    if (typeof identity.fullName !== "string" || identity.fullName.trim().length < 2) {
      details.push("`identity.fullName` must be at least 2 characters.");
    }
    if (typeof identity.degreeProgram !== "string" || !identity.degreeProgram.trim()) {
      details.push("`identity.degreeProgram` is required.");
    }
    if (typeof identity.branch !== "string" || !identity.branch.trim()) {
      details.push("`identity.branch` is required.");
    }
    const hrs = Number(identity.weeklyHoursAvailable);
    if (!Number.isFinite(hrs) || hrs < 1 || hrs > 60) {
      details.push("`identity.weeklyHoursAvailable` must be a number between 1 and 60.");
    }
  }

  const traits = isPlainObject(candidate.discoveryTraits) ? candidate.discoveryTraits : null;
  if (!traits) {
    details.push("Missing `discoveryTraits` object.");
  } else {
    if (!Array.isArray(traits.favoriteSubjects) || traits.favoriteSubjects.length === 0) {
      details.push("Select at least 1 item in `discoveryTraits.favoriteSubjects`.");
    }
    if (!Array.isArray(traits.naturalActivities) || traits.naturalActivities.length === 0) {
      details.push("Select at least 1 item in `discoveryTraits.naturalActivities`.");
    }
    if (!Array.isArray(traits.problemFocus) || traits.problemFocus.length === 0) {
      details.push("Select at least 1 item in `discoveryTraits.problemFocus`.");
    }
    if (typeof traits.twelveMonthGoal !== "string" || traits.twelveMonthGoal.trim().length < 5) {
      details.push("`discoveryTraits.twelveMonthGoal` is required.");
    }
  }

  if (!Array.isArray(candidate.currentSkills)) {
    details.push("`currentSkills` must be an array of skill entries.");
  }

  if (details.length > 0) {
    throw new DiscoverValidationError("Invalid student profile for career matching.", details);
  }

  return candidate as unknown as StudentProfile;
}

export function parseAndValidateRecommendationsResponse(
  rawText: string,
  generatedAt: string,
  validCareerIds: Set<string> = VALID_CAREER_IDS
): { methodologyNote: string; recommendations: CareerRecommendation[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new DiscoverUpstreamError(
      422,
      "MALFORMED_AI_RESPONSE",
      "Gemini returned malformed JSON. Please retry generating your recommendations."
    );
  }

  if (!isPlainObject(parsed)) {
    throw new DiscoverUpstreamError(
      422,
      "MALFORMED_AI_RESPONSE",
      "Gemini response structure was not an object. Please retry."
    );
  }

  const methodologyNote =
    typeof parsed.methodologyNote === "string" && parsed.methodologyNote.trim().length >= 15
      ? parsed.methodologyNote.trim()
      : "";

  if (!methodologyNote) {
    throw new DiscoverUpstreamError(
      422,
      "MALFORMED_AI_RESPONSE",
      "Gemini response omitted the required score methodology explanation."
    );
  }

  if (!Array.isArray(parsed.recommendations)) {
    throw new DiscoverUpstreamError(
      422,
      "MALFORMED_AI_RESPONSE",
      "Gemini response omitted the recommendations list."
    );
  }

  const seenIds = new Set<string>();
  const validated: CareerRecommendation[] = [];

  for (const item of parsed.recommendations) {
    if (!isPlainObject(item)) continue;
    const careerId = typeof item.careerId === "string" ? item.careerId.trim() : "";
    if (!validCareerIds.has(careerId) || seenIds.has(careerId)) {
      continue;
    }

    const rawScore = Number(item.matchScore);
    if (!Number.isFinite(rawScore)) continue;
    const matchScore = Math.max(1, Math.min(99, Math.round(rawScore)));

    const scoreLimitationNote =
      typeof item.scoreLimitationNote === "string" ? item.scoreLimitationNote.trim() : "";
    const fitSummary = typeof item.fitSummary === "string" ? item.fitSummary.trim() : "";
    const firstYearFocus =
      typeof item.firstYearFocus === "string" ? item.firstYearFocus.trim() : "";

    const whyItFits = Array.isArray(item.whyItFits)
      ? item.whyItFits
          .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
          .map((s) => s.trim())
      : [];

    const watchOuts = Array.isArray(item.watchOuts)
      ? item.watchOuts
          .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
          .map((s) => s.trim())
      : [];

    if (
      !scoreLimitationNote ||
      !fitSummary ||
      !firstYearFocus ||
      whyItFits.length === 0 ||
      watchOuts.length === 0
    ) {
      continue;
    }

    seenIds.add(careerId);
    validated.push({
      careerId,
      matchScore,
      scoreLimitationNote,
      fitSummary,
      whyItFits: whyItFits.slice(0, 4),
      watchOuts: watchOuts.slice(0, 3),
      firstYearFocus,
      generatedAt,
    });
  }

  if (validated.length < 4 || validated.length > 5) {
    throw new DiscoverUpstreamError(
      422,
      "MALFORMED_AI_RESPONSE",
      "Gemini returned an invalid number of canonical career recommendations. Please retry."
    );
  }

  validated.sort((a, b) => b.matchScore - a.matchScore);
  return { methodologyNote, recommendations: validated };
}

function buildRecommendationPrompt(profile: StudentProfile): string {
  const catalogContext = CAREER_CATALOG.map((track) => ({
    id: track.id,
    title: track.title,
    domain: CAREER_DOMAIN_LABELS[track.domain],
    beginnerFriendly: track.beginnerFriendly,
    codingIntensity: track.codingIntensity,
    mathDepth: track.mathDepth,
    designProductWeight: track.designProductWeight,
    learningCurve: track.learningCurve,
    internshipAccessibility: track.internshipAccessibility,
    tagline: track.tagline,
    honestTradeOff: track.honestTradeOff,
  }));

  const studentContext = {
    identity: profile.identity,
    discoveryTraits: profile.discoveryTraits,
    skills: profile.currentSkills.map((s) => ({
      name: s.name,
      category: s.category,
      proficiency: s.proficiency,
    })),
  };

  return [
    "Analyze the following college student's self-reported profile and select 4 or 5 best-fit career tracks strictly from the provided CareerOS catalog.",
    "",
    "STRICT GROUNDING RULES:",
    "1. You MUST choose `careerId` values ONLY from the `id` field in the catalog below. Never invent new IDs or career titles.",
    "2. Base every reason strictly on the student's actual subjects, activities, work style, problem focus, weekly hours, and current skill ratings. NEVER invent GPAs, past projects, internships, certifications, or achievements not stated in the profile.",
    "3. Match scores (1–99) are directional exploratory alignment signals—NOT predictive aptitude test scores or job guarantees. Clearly explain this limitation in `methodologyNote` and in each `scoreLimitationNote`.",
    "4. Tailor `firstYearFocus` specifically to a student with their academic year and weekly hours budget.",
    "",
    "STUDENT PROFILE:",
    JSON.stringify(studentContext, null, 2),
    "",
    "CAREER CATALOG (12 CANONICAL TRACKS):",
    JSON.stringify(catalogContext, null, 2),
  ].join("\n");
}

function mapGeminiUpstreamError(err: unknown): DiscoverUpstreamError {
  if (err instanceof DiscoverUpstreamError) return err;
  const raw = err instanceof Error ? err.message : String(err);

  if (raw.includes("API_KEY_INVALID") || (raw.includes("400") && raw.toLowerCase().includes("api key"))) {
    return new DiscoverUpstreamError(
      500,
      "API_KEY_INVALID",
      "Server Gemini API key was rejected. Check Settings > Secrets."
    );
  }
  if (raw.includes("PERMISSION_DENIED") || raw.includes("403")) {
    return new DiscoverUpstreamError(
      500,
      "PERMISSION_DENIED",
      "Gemini API permission denied. Check key permissions in Settings > Secrets."
    );
  }
  if (raw.includes("NOT_FOUND") || raw.includes("404")) {
    return new DiscoverUpstreamError(
      500,
      "MODEL_NOT_FOUND",
      `Configured Gemini model '${getConfiguredGeminiModel()}' was not found or is unsupported.`
    );
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return new DiscoverUpstreamError(
      429,
      "RESOURCE_EXHAUSTED",
      "Gemini API rate limit or quota reached (429). Please retry in a moment."
    );
  }
  if (raw.includes("UNAVAILABLE") || raw.includes("503")) {
    return new DiscoverUpstreamError(
      500,
      "SERVICE_UNAVAILABLE",
      "Gemini service is temporarily busy (503). Please retry shortly."
    );
  }

  return new DiscoverUpstreamError(
    500,
    "GEMINI_REQUEST_FAILED",
    "Failed to generate career recommendations from Gemini. Please retry."
  );
}

function isRetryableError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return raw.includes("503") || raw.includes("UNAVAILABLE") || raw.includes("429");
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function generateCareerRecommendations(
  profile: StudentProfile
): Promise<RecommendResponsePayload> {
  if (!hasGeminiApiKey()) {
    throw new DiscoverUpstreamError(
      500,
      "MISSING_API_KEY",
      "Server GEMINI_API_KEY is not configured. Add it in Settings > Secrets."
    );
  }

  const model = getConfiguredGeminiModel();
  const ai = createGeminiClient();
  const prompt = buildRecommendationPrompt(profile);
  const generatedAt = new Date().toISOString();

  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            "You are an honest, supportive college career advisor for BTech and university students. Return concise, grounded, practical career recommendations strictly adhering to the JSON schema and provided career IDs.",
          responseMimeType: "application/json",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              methodologyNote: {
                type: Type.STRING,
                description:
                  "A 1-2 sentence transparent explanation of how these exploratory match scores are estimated from self-reported traits and their limitations.",
              },
              recommendations: {
                type: Type.ARRAY,
                description:
                  "4 to 5 ranked career recommendations using exact canonical career IDs from the catalog.",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    careerId: { type: Type.STRING },
                    matchScore: { type: Type.INTEGER },
                    scoreLimitationNote: { type: Type.STRING },
                    fitSummary: { type: Type.STRING },
                    whyItFits: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    watchOuts: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    firstYearFocus: { type: Type.STRING },
                  },
                  required: [
                    "careerId",
                    "matchScore",
                    "scoreLimitationNote",
                    "fitSummary",
                    "whyItFits",
                    "watchOuts",
                    "firstYearFocus",
                  ],
                },
              },
            },
            required: ["methodologyNote", "recommendations"],
          },
        },
      });

      const rawText = (response.text ?? "").trim();
      const validated = parseAndValidateRecommendationsResponse(rawText, generatedAt);
      return {
        ...validated,
        model,
        generatedAt,
      };
    } catch (err) {
      lastError = err;
      if (attempt < 3 && isRetryableError(err)) {
        await sleep(450 * attempt);
        continue;
      }
      break;
    }
  }

  const mapped = mapGeminiUpstreamError(lastError);
  console.error(`[Discover recommend failed] model=${model} code=${mapped.code}`);
  throw mapped;
}

const VALID_SKILL_CATEGORIES = new Set([
  "programming",
  "core-cs",
  "data-math",
  "design-product",
  "tools-collab",
]);

const VALID_GAP_STATUSES = new Set([
  "foundation-met",
  "priority-next",
  "long-term-stretch",
]);

const VALID_CURRENT_LEVELS = new Set(["none", "beginner", "intermediate"]);

export function validateSkillGapRequest(body: unknown): {
  profile: StudentProfile;
  careerId: string;
} {
  if (!isPlainObject(body)) {
    throw new DiscoverValidationError("Request body must be a JSON object.", [
      "Expected `{ profile: StudentProfile, careerId: string }`.",
    ]);
  }

  const careerId = typeof body.careerId === "string" ? body.careerId.trim() : "";
  const details: string[] = [];

  if (!careerId || !VALID_CAREER_IDS.has(careerId)) {
    details.push("`careerId` must be a valid canonical career ID from the CareerOS catalog.");
  }

  let profile: StudentProfile | null = null;
  try {
    profile = validateRecommendProfileInput(body);
  } catch (err) {
    if (err instanceof DiscoverValidationError) {
      details.push(...err.details);
    } else {
      details.push("Invalid student profile.");
    }
  }

  if (details.length > 0 || !profile) {
    throw new DiscoverValidationError("Invalid skill-gap diagnostic request.", details);
  }

  return { profile, careerId };
}

export function parseAndValidateSkillGapResponse(
  rawText: string,
  careerId: string,
  generatedAt: string
): import("../src/domain/types.ts").SkillGapReport {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new DiscoverUpstreamError(
      422,
      "MALFORMED_AI_RESPONSE",
      "Gemini returned malformed JSON for skill-gap analysis. Please retry."
    );
  }

  if (!isPlainObject(parsed)) {
    throw new DiscoverUpstreamError(
      422,
      "MALFORMED_AI_RESPONSE",
      "Gemini skill-gap response was not a valid JSON object."
    );
  }

  const readinessSummary =
    typeof parsed.readinessSummary === "string" ? parsed.readinessSummary.trim() : "";
  if (!readinessSummary) {
    throw new DiscoverUpstreamError(
      422,
      "MALFORMED_AI_RESPONSE",
      "Gemini skill-gap response omitted readinessSummary."
    );
  }

  if (!Array.isArray(parsed.items)) {
    throw new DiscoverUpstreamError(
      422,
      "MALFORMED_AI_RESPONSE",
      "Gemini skill-gap response omitted skill items."
    );
  }

  const validatedItems: import("../src/domain/types.ts").SkillGapItem[] = [];
  for (const item of parsed.items) {
    if (!isPlainObject(item)) continue;
    const skillId = typeof item.skillId === "string" ? item.skillId.trim() : "";
    const skillName = typeof item.skillName === "string" ? item.skillName.trim() : "";
    const category =
      typeof item.category === "string" && VALID_SKILL_CATEGORIES.has(item.category)
        ? (item.category as import("../src/domain/types.ts").SkillCategory)
        : "core-cs";
    const status =
      typeof item.status === "string" && VALID_GAP_STATUSES.has(item.status)
        ? (item.status as import("../src/domain/types.ts").SkillGapStatus)
        : null;
    const currentLevel =
      typeof item.currentLevel === "string" && VALID_CURRENT_LEVELS.has(item.currentLevel)
        ? (item.currentLevel as import("../src/domain/types.ts").SkillProficiency)
        : "none";
    const targetLevel = typeof item.targetLevel === "string" ? item.targetLevel.trim() : "";
    const rationale = typeof item.rationale === "string" ? item.rationale.trim() : "";
    const firstStepIdea =
      typeof item.firstStepIdea === "string" ? item.firstStepIdea.trim() : "";

    if (!skillId || !skillName || !status || !targetLevel || !rationale || !firstStepIdea) {
      continue;
    }

    validatedItems.push({
      skillId,
      skillName,
      category,
      status,
      currentLevel,
      targetLevel,
      rationale,
      firstStepIdea,
    });
  }

  if (validatedItems.length < 3) {
    throw new DiscoverUpstreamError(
      422,
      "MALFORMED_AI_RESPONSE",
      "Gemini returned too few validated skill-gap items. Please retry."
    );
  }

  const explorationAreas = Array.isArray(parsed.explorationAreas)
    ? parsed.explorationAreas
        .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
        .map((s) => s.trim())
        .slice(0, 5)
    : [];

  return {
    careerId,
    readinessSummary,
    items: validatedItems,
    explorationAreas,
    generatedAt,
  };
}

function buildSkillGapPrompt(
  profile: StudentProfile,
  track: (typeof CAREER_CATALOG)[number]
): string {
  return [
    `Perform a personalized skill-gap diagnostic for a student exploring "${track.title}" (careerId: "${track.id}").`,
    "",
    "STRICT RULES:",
    "1. Evaluate every core skill listed for this career track AND connect to the student's actual baseline ratings (`none` = Unfamiliar, `beginner` = Learning, `intermediate` = Comfortable).",
    "2. Categorize each skill into exact `status` values:",
    '   - `"foundation-met"`: Student already has comfortable/sufficient starting familiarity for a first-year student.',
    '   - `"priority-next"`: Essential foundation or core skill the student should tackle next.',
    '   - `"long-term-stretch"`: Advanced or later-year stretch skill to explore after foundations.',
    "3. Explain clearly in `rationale` WHY each skill matters specifically for this career.",
    "4. Provide a realistic, beginner-friendly `firstStepIdea` calibrated to their weekly hours budget without inventing unverified qualifications.",
    "5. Include 2–4 concise `explorationAreas` for broader domain curiosity.",
    "",
    "STUDENT CONTEXT:",
    JSON.stringify(
      {
        identity: profile.identity,
        favoriteSubjects: profile.discoveryTraits.favoriteSubjects,
        twelveMonthGoal: profile.discoveryTraits.twelveMonthGoal,
        currentSkills: profile.currentSkills,
      },
      null,
      2
    ),
    "",
    "TARGET CAREER TRACK:",
    JSON.stringify(
      {
        id: track.id,
        title: track.title,
        domain: CAREER_DOMAIN_LABELS[track.domain],
        learningCurve: track.learningCurve,
        coreSkills: track.coreSkills,
        firstYearProjects: track.firstYearProjects,
      },
      null,
      2
    ),
  ].join("\n");
}

export async function generateSkillGapReport(
  profile: StudentProfile,
  careerId: string
): Promise<{
  report: import("../src/domain/types.ts").SkillGapReport;
  model: string;
}> {
  if (!hasGeminiApiKey()) {
    throw new DiscoverUpstreamError(
      500,
      "MISSING_API_KEY",
      "Server GEMINI_API_KEY is not configured. Add it in Settings > Secrets."
    );
  }

  const track = CAREER_CATALOG.find((c) => c.id === careerId);
  if (!track) {
    throw new DiscoverValidationError("Invalid careerId.", [
      `Unknown careerId '${careerId}'.`,
    ]);
  }

  const model = getConfiguredGeminiModel();
  const ai = createGeminiClient();
  const prompt = buildSkillGapPrompt(profile, track);
  const generatedAt = new Date().toISOString();

  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            "You are a practical university technical mentor. Diagnose skill gaps honestly, encourage beginners, and return strict structured JSON.",
          responseMimeType: "application/json",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              readinessSummary: { type: Type.STRING },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    skillId: { type: Type.STRING },
                    skillName: { type: Type.STRING },
                    category: {
                      type: Type.STRING,
                      description:
                        "One of: programming, core-cs, data-math, design-product, tools-collab",
                    },
                    status: {
                      type: Type.STRING,
                      description:
                        "One of: foundation-met, priority-next, long-term-stretch",
                    },
                    currentLevel: {
                      type: Type.STRING,
                      description: "One of: none, beginner, intermediate",
                    },
                    targetLevel: { type: Type.STRING },
                    rationale: { type: Type.STRING },
                    firstStepIdea: { type: Type.STRING },
                  },
                  required: [
                    "skillId",
                    "skillName",
                    "category",
                    "status",
                    "currentLevel",
                    "targetLevel",
                    "rationale",
                    "firstStepIdea",
                  ],
                },
              },
              explorationAreas: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ["readinessSummary", "items", "explorationAreas"],
          },
        },
      });

      const rawText = (response.text ?? "").trim();
      const report = parseAndValidateSkillGapResponse(rawText, careerId, generatedAt);
      return { report, model };
    } catch (err) {
      lastError = err;
      if (attempt < 3 && isRetryableError(err)) {
        await sleep(450 * attempt);
        continue;
      }
      break;
    }
  }

  const mapped = mapGeminiUpstreamError(lastError);
  console.error(`[Discover skill-gaps failed] model=${model} code=${mapped.code}`);
  throw mapped;
}

