import { CAREER_CATALOG, CAREER_DOMAIN_LABELS, getCareerTrackById } from "../src/data/careerCatalog.ts";
import { findCatalogEntriesForContext } from "../src/domain/catalogValidation.ts";
import type {
  AiExecutionMetadata,
  CareerAgentResponse,
  CareerComparisonBreakdown,
  CareerComparisonResponse,
  CareerRoadmapResponse,
  LearningPlanModule,
  LearningPlanResponse,
  RoadmapPhase,
} from "../src/domain/aiTypes.ts";
import type {
  CareerRecommendation,
  CareerTrack,
  SkillGapItem,
  SkillGapReport,
  SkillGapStatus,
  SkillProficiency,
  StudentProfile,
} from "../src/domain/types.ts";

function getSkillProficiencyMap(profile: StudentProfile): Map<string, SkillProficiency> {
  const map = new Map<string, SkillProficiency>();
  for (const s of profile.currentSkills) {
    map.set(s.skillId, s.proficiency);
  }
  return map;
}

function scoreTrackDeterministically(track: CareerTrack, profile: StudentProfile): {
  score: number;
  reasons: string[];
} {
  let score = 52;
  const reasons: string[] = [];
  const skills = getSkillProficiencyMap(profile);

  const workStyle = profile.discoveryTraits.workStylePreference;
  if (workStyle === "deep-technical" && track.codingIntensity >= 4) {
    score += 12;
    reasons.push("Strong fit for your preference for deep technical systems and engineering logic.");
  } else if (workStyle === "user-facing-product" && track.designProductWeight >= 4) {
    score += 14;
    reasons.push("Matches your interest in user-facing product thinking and visual experience.");
  } else if (workStyle === "research-analytical" && track.mathDepth >= 4) {
    score += 13;
    reasons.push("Aligns with your preference for analytical modeling, data, and empirical discovery.");
  } else if (workStyle === "hybrid-builder" && track.codingIntensity >= 3 && track.designProductWeight >= 2) {
    score += 12;
    reasons.push("Fits your hybrid builder style combining code with tangible product outcomes.");
  }

  if (profile.identity.academicYear === "1st-year" && track.beginnerFriendly) {
    score += 7;
    reasons.push("Beginner-friendly ramp well suited for building early momentum in your first year.");
  }

  const subjects = profile.discoveryTraits.favoriteSubjects.join(" ").toLowerCase();
  const focus = profile.discoveryTraits.problemFocus.join(" ").toLowerCase();
  const activities = profile.discoveryTraits.naturalActivities.join(" ").toLowerCase();

  if (
    (focus.includes("ai") || subjects.includes("probability")) &&
    (track.domain === "ai-data")
  ) {
    score += 14;
    reasons.push("Directly connects to your stated interest in AI, statistics, and data patterns.");
  }
  if (
    (focus.includes("web") || activities.includes("apps or websites")) &&
    (track.id === "fullstack-engineering" || track.id === "mobile-app-engineering")
  ) {
    score += 14;
    reasons.push("Matches your goal of building interactive web or mobile apps users can click.");
  }
  if (
    (focus.includes("cloud") || activities.includes("servers")) &&
    (track.id === "cloud-devops-platform" || track.id === "backend-distributed-systems")
  ) {
    score += 13;
    reasons.push("Aligns with your interest in backend APIs, servers, and automation tooling.");
  }
  if (
    (focus.includes("security") || activities.includes("breaking things")) &&
    track.id === "cybersecurity-appsec"
  ) {
    score += 16;
    reasons.push("Matches your curiosity around security testing and defensive engineering.");
  }
  if (
    (focus.includes("games") || subjects.includes("physics")) &&
    track.id === "game-graphics-engineering"
  ) {
    score += 14;
    reasons.push("Connects physics, math, and interactive graphics simulation.");
  }
  if (
    (subjects.includes("design") || activities.includes("sketching interfaces")) &&
    track.domain === "product-design"
  ) {
    score += 13;
    reasons.push("Aligns with your interest in interface sketching, communication, or product strategy.");
  }

  // Reward starter skill familiarity
  let matchedSkills = 0;
  for (const req of track.coreSkills) {
    const level = skills.get(req.skillId);
    if (level === "intermediate") {
      score += 5;
      matchedSkills += 1;
    } else if (level === "beginner") {
      score += 2;
      matchedSkills += 1;
    }
  }
  if (matchedSkills > 0) {
    reasons.push(
      `You already have starting familiarity in ${matchedSkills} relevant baseline skill${matchedSkills === 1 ? "" : "s"}.`
    );
  }

  if (reasons.length === 0) {
    reasons.push(track.whyStudentsLikeIt);
  }

  return {
    score: Math.max(40, Math.min(95, Math.round(score))),
    reasons: reasons.slice(0, 4),
  };
}

export function buildRuleBasedRecommendations(
  profile: StudentProfile,
  generatedAt: string,
  fallbackReason: string
): { methodologyNote: string; recommendations: CareerRecommendation[] } {
  const scored = CAREER_CATALOG.map((track) => {
    const { score, reasons } = scoreTrackDeterministically(track, profile);
    return { track, score, reasons };
  }).sort((a, b) => b.score - a.score);

  const topTracks = scored.slice(0, 4);
  const recommendations: CareerRecommendation[] = topTracks.map(({ track, score, reasons }) => ({
    careerId: track.id,
    matchScore: score,
    scoreLimitationNote:
      "Computed via CareerOS deterministic rule-based matching because Gemini AI was unavailable. Treat this score as an exploratory heuristic signal.",
    fitSummary: `${track.tagline} Selected deterministically for your ${profile.identity.academicYear} ${profile.identity.branch} profile.`,
    whyItFits: reasons,
    watchOuts: [track.honestTradeOff, `Internship competitiveness: ${track.internshipAccessibility}.`],
    firstYearFocus: `With ~${profile.identity.weeklyHoursAvailable} hrs/week, start with ${track.coreSkills[0]?.name ?? "core fundamentals"} and build: ${track.firstYearProjects[0]}.`,
    generatedAt,
  }));

  return {
    methodologyNote: `Rule-based heuristic fallback active (${fallbackReason}). Scores reflect deterministic alignment against your stated subjects, work style, problem focus, and starter skill levels rather than live Gemini reasoning.`,
    recommendations,
  };
}

export function buildRuleBasedComparison(
  profile: StudentProfile,
  careerIds: string[],
  generatedAt: string,
  fallbackMeta: AiExecutionMetadata
): CareerComparisonResponse {
  const tracks = careerIds
    .map((id) => getCareerTrackById(id))
    .filter((t): t is CareerTrack => Boolean(t));

  const ranked = tracks
    .map((track) => ({ track, ...scoreTrackDeterministically(track, profile) }))
    .sort((a, b) => b.score - a.score);

  const bestTrack = ranked[0]?.track ?? tracks[0];
  const breakdowns: CareerComparisonBreakdown[] = tracks.map((track) => ({
    careerId: track.id,
    fitHeadline: `${CAREER_DOMAIN_LABELS[track.domain]} · ${track.learningCurve} learning curve`,
    keyAdvantage: track.whyStudentsLikeIt,
    keyChallenge: track.honestTradeOff,
    recommendedFirstExperiment:
      track.firstYearProjects[0] ?? `Build a starter ${track.title} mini-project.`,
  }));

  const resources = findCatalogEntriesForContext({
    careerIds,
    kind: "learning-resource",
    maxItems: 4,
  });

  return {
    careerIds,
    bestStartingFitCareerId: bestTrack.id,
    comparisonSummary: `Based on deterministic profile scoring (${profile.identity.weeklyHoursAvailable} hrs/week, ${profile.discoveryTraits.workStylePreference}), ${bestTrack.title} currently stands out as the most accessible starting fit among your ${tracks.length} shortlisted paths.`,
    tradeOffHighlights: tracks.map(
      (t) =>
        `${t.title}: coding ${t.codingIntensity}/5, math ${t.mathDepth}/5, internships ${t.internshipAccessibility}.`
    ),
    careerBreakdowns: breakdowns,
    decisionNextStep: `Spend 2 weeks completing a small starter experiment in ${bestTrack.title} (${bestTrack.firstYearProjects[0]}) and inspect its Skill Gaps tab before committing.`,
    resourceIds: resources.map((r) => r.id),
    resolvedResources: resources,
    noVerifiedMatch: resources.length === 0,
    noMatchNotice:
      resources.length === 0
        ? "No curated catalog resource matched this comparison selection yet."
        : undefined,
    generatedAt,
    aiMeta: fallbackMeta,
  };
}

export function buildRuleBasedSkillGaps(
  profile: StudentProfile,
  careerId: string,
  generatedAt: string
): SkillGapReport {
  const track = getCareerTrackById(careerId) ?? CAREER_CATALOG[0];
  const skills = getSkillProficiencyMap(profile);

  const items: SkillGapItem[] = track.coreSkills.map((req) => {
    const currentLevel: SkillProficiency = skills.get(req.skillId) ?? "none";
    let status: SkillGapStatus;
    if (currentLevel === "intermediate") {
      status = "foundation-met";
    } else if (req.priority === "stretch") {
      status = "long-term-stretch";
    } else {
      status = "priority-next";
    }

    return {
      skillId: req.skillId,
      skillName: req.name,
      category: req.category,
      status,
      currentLevel,
      targetLevel:
        req.priority === "foundation"
          ? "Comfortable basics"
          : req.priority === "core"
            ? "Project-ready intermediate"
            : "Applied advanced exploration",
      rationale: `${req.name} is a ${req.priority} prerequisite for ${track.title}.`,
      firstStepIdea:
        currentLevel === "intermediate"
          ? `Apply ${req.name} directly in a small project: ${track.firstYearProjects[0]}.`
          : `Dedicate 3–4 hours this week to structured fundamentals in ${req.name}.`,
    };
  });

  const skillTags = track.coreSkills.map((s) => s.skillId);
  const resources = findCatalogEntriesForContext({
    careerIds: [track.id],
    skillTags,
    maxItems: 5,
  });

  const priorityCount = items.filter((i) => i.status === "priority-next").length;

  return {
    careerId: track.id,
    readinessSummary: `Deterministic baseline check for ${track.title}: ${priorityCount} priority prerequisite${priorityCount === 1 ? "" : "s"} identified for your ${profile.identity.weeklyHoursAvailable} hrs/week study budget.`,
    items,
    explorationAreas: track.entryRoles.slice(0, 3),
    recommendedResourceIds: resources.map((r) => r.id),
    resolvedResources: resources,
    noVerifiedMatch: resources.length === 0,
    noMatchNotice:
      resources.length === 0
        ? "No curated catalog resource matched this track's skill gaps yet."
        : undefined,
    generatedAt,
  };
}

export function buildRuleBasedRoadmap(
  profile: StudentProfile,
  careerId: string,
  generatedAt: string,
  fallbackMeta: AiExecutionMetadata
): CareerRoadmapResponse {
  const track = getCareerTrackById(careerId) ?? CAREER_CATALOG[0];
  const hrs = profile.identity.weeklyHoursAvailable;

  const foundationSkills = track.coreSkills
    .filter((s) => s.priority === "foundation")
    .map((s) => s.name);
  const coreSkills = track.coreSkills
    .filter((s) => s.priority === "core")
    .map((s) => s.name);
  const stretchSkills = track.coreSkills
    .filter((s) => s.priority === "stretch")
    .map((s) => s.name);

  const phase1Resources = findCatalogEntriesForContext({
    careerIds: [track.id],
    skillTags: track.coreSkills.filter((s) => s.priority === "foundation").map((s) => s.skillId),
    kind: "learning-resource",
    maxItems: 3,
  });
  const phase2Resources = findCatalogEntriesForContext({
    careerIds: [track.id],
    skillTags: track.coreSkills.filter((s) => s.priority === "core").map((s) => s.skillId),
    kind: "learning-resource",
    maxItems: 3,
  });
  const phase3Resources = findCatalogEntriesForContext({
    careerIds: [track.id],
    skillTags: track.coreSkills.map((s) => s.skillId),
    kind: "learning-resource",
    maxItems: 3,
  });
  const opportunities = findCatalogEntriesForContext({
    careerIds: [track.id],
    kind: "opportunity",
    maxItems: 3,
  });

  const phases: RoadmapPhase[] = [
    {
      phaseNumber: 1,
      title: "Phase 1: Core Foundations",
      durationLabel: hrs >= 12 ? "Weeks 1–4" : "Weeks 1–6",
      focusSkills: foundationSkills.length > 0 ? foundationSkills : [track.coreSkills[0]?.name ?? "Core Basics"],
      milestones: [
        `Complete introductory documentation and small drills at ~${hrs} hrs/week.`,
        "Set up Git version control and document weekly notes in a public repo.",
      ],
      deliverable: "2–3 small foundational exercises committed to GitHub.",
      resourceIds: phase1Resources.map((r) => r.id),
      resolvedResources: phase1Resources,
      noVerifiedMatch: phase1Resources.length === 0,
    },
    {
      phaseNumber: 2,
      title: "Phase 2: Guided Project Building",
      durationLabel: hrs >= 12 ? "Weeks 5–10" : "Weeks 7–14",
      focusSkills: coreSkills.length > 0 ? coreSkills : ["Applied Core Stack"],
      milestones: [
        "Build and ship your first end-to-end starter project.",
        "Test edge cases and write a clear README explaining architecture decisions.",
      ],
      deliverable: track.firstYearProjects[0] ?? `Working starter ${track.title} project.`,
      resourceIds: phase2Resources.map((r) => r.id),
      resolvedResources: phase2Resources,
      noVerifiedMatch: phase2Resources.length === 0,
    },
    {
      phaseNumber: 3,
      title: "Phase 3: Portfolio Polish & Opportunities",
      durationLabel: "Months 4–6",
      focusSkills: stretchSkills.length > 0 ? stretchSkills : ["Testing & Stretch Depth"],
      milestones: [
        "Participate in a student hackathon, open-source sprint, or challenge.",
        `Tailor project showcase toward ${track.entryRoles[0] ?? "entry-level roles"}.`,
      ],
      deliverable: track.firstYearProjects[1] ?? "Second portfolio project + live demo.",
      resourceIds: phase3Resources.map((r) => r.id),
      resolvedResources: phase3Resources,
      noVerifiedMatch: phase3Resources.length === 0,
    },
  ];

  const noVerifiedMatch =
    phases.every((p) => p.resolvedResources.length === 0) && opportunities.length === 0;

  return {
    careerId: track.id,
    horizonLabel: `6-Month ${profile.identity.academicYear} Roadmap (${hrs} hrs/wk)`,
    overview: `Deterministic 3-phase progression into ${track.title}, calibrated for ${profile.identity.fullName} (${profile.identity.degreeProgram} · ${profile.identity.branch}).`,
    phases,
    opportunityIds: opportunities.map((o) => o.id),
    resolvedOpportunities: opportunities,
    noVerifiedMatch,
    noMatchNotice: noVerifiedMatch
      ? "No curated resources or opportunities matched this roadmap."
      : undefined,
    generatedAt,
    aiMeta: fallbackMeta,
  };
}

export function buildRuleBasedLearningPlan(
  profile: StudentProfile,
  careerId: string,
  focusSkillIds: string[],
  generatedAt: string,
  fallbackMeta: AiExecutionMetadata
): LearningPlanResponse {
  const track = getCareerTrackById(careerId) ?? CAREER_CATALOG[0];
  const hrs = profile.identity.weeklyHoursAvailable;
  const skills = getSkillProficiencyMap(profile);

  const selectedSkills =
    focusSkillIds.length > 0
      ? track.coreSkills.filter((s) => focusSkillIds.includes(s.skillId))
      : track.coreSkills.filter((s) => skills.get(s.skillId) !== "intermediate").slice(0, 4);

  const targetList = selectedSkills.length >= 2 ? selectedSkills : track.coreSkills.slice(0, 3);

  const modules: LearningPlanModule[] = targetList.map((skill, idx) => {
    const res = findCatalogEntriesForContext({
      careerIds: [track.id],
      skillTags: [skill.skillId],
      kind: "learning-resource",
      maxItems: 2,
    });

    return {
      moduleNumber: idx + 1,
      title: `Module ${idx + 1}: ${skill.name}`,
      targetSkill: skill.name,
      estimatedHours: Math.max(4, Math.min(24, hrs)),
      activities: [
        `Read official introductory guide and work through hands-on examples for ${skill.name}.`,
        `Build a small focused exercise applying ${skill.name} toward ${track.title}.`,
      ],
      checkpoint: `Explain core concepts of ${skill.name} and commit one working sample to GitHub.`,
      resourceIds: res.map((r) => r.id),
      resolvedResources: res,
      noVerifiedMatch: res.length === 0,
    };
  });

  const noVerifiedMatch = modules.every((m) => m.resolvedResources.length === 0);

  return {
    careerId: track.id,
    weeklyHoursBudget: hrs,
    planSummary: `Deterministic ${modules.length}-module learning plan for ${track.title} paced at ${hrs} hrs/week.`,
    modules,
    noVerifiedMatch,
    noMatchNotice: noVerifiedMatch
      ? "No curated catalog learning resources matched the modules in this plan."
      : undefined,
    generatedAt,
    aiMeta: fallbackMeta,
  };
}

export function buildRuleBasedCareerAgentResponse(
  profile: StudentProfile,
  message: string,
  generatedAt: string,
  fallbackMeta: AiExecutionMetadata
): CareerAgentResponse {
  const targetId =
    profile.careerState.targetCareerId ??
    profile.careerState.shortlistedCareerIds[0] ??
    profile.discoveryOutputs.recommendations[0]?.careerId ??
    CAREER_CATALOG[0].id;
  const track = getCareerTrackById(targetId) ?? CAREER_CATALOG[0];

  const lowerMsg = message.toLowerCase();
  const inferredSkillTags = track.coreSkills.map((s) => s.skillId);

  const resources = findCatalogEntriesForContext({
    careerIds: [track.id, ...profile.careerState.shortlistedCareerIds],
    skillTags: inferredSkillTags,
    kind: "learning-resource",
    maxItems: 3,
  });

  const opportunities = findCatalogEntriesForContext({
    careerIds: [track.id, ...profile.careerState.shortlistedCareerIds],
    kind: "opportunity",
    maxItems: 2,
  });

  let directAnswer: string;
  if (lowerMsg.includes("internship") || lowerMsg.includes("hackathon") || lowerMsg.includes("opportunit")) {
    directAnswer = `For ${track.title} (internship accessibility: ${track.internshipAccessibility}), focus on shipping 1–2 tangible projects like "${track.firstYearProjects[0]}" and joining student hackathons or open-source starter programs listed below.`;
  } else if (lowerMsg.includes("project") || lowerMsg.includes("build") || lowerMsg.includes("portfolio")) {
    directAnswer = `To build momentum in ${track.title} within ${profile.identity.weeklyHoursAvailable} hrs/week, start with "${track.firstYearProjects[0]}" and use Git/GitHub from day one so your work is demo-ready.`;
  } else {
    directAnswer = `Based on your ${profile.identity.academicYear} ${profile.identity.branch} profile and focus on ${track.title}, prioritize ${track.coreSkills.slice(0, 2).map((s) => s.name).join(" and ")} while pacing yourself at ${profile.identity.weeklyHoursAvailable} hrs/week.`;
  }

  const noVerifiedMatch = resources.length === 0 && opportunities.length === 0;

  return {
    replySummary: `Rule-based guidance for ${track.title}`,
    directAnswer,
    actionSteps: [
      `Focus this week on ${track.coreSkills[0]?.name ?? "core fundamentals"} (~${Math.max(2, Math.round(profile.identity.weeklyHoursAvailable / 2))} hrs).`,
      `Scope a small build around: ${track.firstYearProjects[0]}.`,
      opportunities.length > 0
        ? `Bookmark ${opportunities[0].title} for practical hands-on experience.`
        : "Review the Explore Catalog to compare adjacent career tracks.",
    ],
    referencedCareerIds: [track.id],
    resourceIds: resources.map((r) => r.id),
    resolvedResources: resources,
    opportunityIds: opportunities.map((o) => o.id),
    resolvedOpportunities: opportunities,
    noVerifiedMatch,
    noMatchNotice: noVerifiedMatch
      ? "No curated catalog resource matched this question."
      : undefined,
    groundingNote:
      "Generated via CareerOS deterministic rule-based advisor fallback because Gemini AI was unavailable. Recommendations use your saved profile and curated catalog only.",
    generatedAt,
    aiMeta: fallbackMeta,
  };
}
