import type { CuratedCatalogEntry } from "../data/learningCatalog.ts";
import type {
  AiExecutionMetadata,
  CareerAgentTurn,
  CareerComparisonResponse,
  CareerRoadmapResponse,
  LearningPlanResponse,
} from "./aiTypes.ts";

export const CURRENT_PROFILE_SCHEMA_VERSION = 1;

export type AcademicYear =
  | "1st-year"
  | "2nd-year"
  | "3rd-year"
  | "4th-year"
  | "graduate";

export type SkillProficiency = "none" | "beginner" | "intermediate";

export type SkillCategory =
  | "programming"
  | "core-cs"
  | "data-math"
  | "design-product"
  | "tools-collab";

export type WorkStylePreference =
  | "deep-technical"
  | "user-facing-product"
  | "research-analytical"
  | "hybrid-builder";

export type CollaborationStyle =
  | "independent-maker"
  | "small-team"
  | "cross-functional-lead";

export type CareerDomain =
  | "software-engineering"
  | "ai-data"
  | "cloud-security"
  | "systems-hardware"
  | "product-design";

export type LearningCurve = "gentle" | "moderate" | "steep";

export type InternshipAccessibility = "high" | "moderate" | "selective";

export type FutureModuleId =
  | "roadmap"
  | "learn"
  | "build"
  | "opportunities"
  | "identity"
  | "jobs"
  | "agent";

export interface StudentIdentity {
  fullName: string;
  degreeProgram: string;
  branch: string;
  academicYear: AcademicYear;
  weeklyHoursAvailable: number;
}

export interface DiscoveryTraits {
  favoriteSubjects: string[];
  naturalActivities: string[];
  workStylePreference: WorkStylePreference;
  problemFocus: string[];
  collaborationStyle: CollaborationStyle;
  twelveMonthGoal: string;
}

export interface StudentSkillEntry {
  skillId: string;
  name: string;
  category: SkillCategory;
  proficiency: SkillProficiency;
}

export interface CareerSkillRequirement {
  skillId: string;
  name: string;
  category: SkillCategory;
  priority: "foundation" | "core" | "stretch";
}

export interface CareerTrack {
  id: string;
  title: string;
  domain: CareerDomain;
  tagline: string;
  summary: string;
  beginnerFriendly: boolean;
  codingIntensity: 1 | 2 | 3 | 4 | 5;
  mathDepth: 1 | 2 | 3 | 4 | 5;
  designProductWeight: 1 | 2 | 3 | 4 | 5;
  learningCurve: LearningCurve;
  internshipAccessibility: InternshipAccessibility;
  dailyWorkBalance: {
    building: number;
    problemSolving: number;
    collaboration: number;
  };
  coreSkills: CareerSkillRequirement[];
  firstYearProjects: string[];
  entryRoles: string[];
  whyStudentsLikeIt: string;
  honestTradeOff: string;
}

export interface CareerRecommendation {
  careerId: string;
  matchScore: number;
  scoreLimitationNote?: string;
  fitSummary: string;
  whyItFits: string[];
  watchOuts: string[];
  firstYearFocus: string;
  generatedAt: string;
}

export type SkillGapStatus =
  | "foundation-met"
  | "priority-next"
  | "long-term-stretch";

export interface SkillGapItem {
  skillId: string;
  skillName: string;
  category: SkillCategory;
  status: SkillGapStatus;
  currentLevel: SkillProficiency;
  targetLevel: string;
  rationale: string;
  firstStepIdea: string;
}

export interface SkillGapReport {
  careerId: string;
  readinessSummary: string;
  items: SkillGapItem[];
  explorationAreas: string[];
  recommendedResourceIds?: string[];
  resolvedResources?: CuratedCatalogEntry[];
  noVerifiedMatch?: boolean;
  noMatchNotice?: string;
  aiMeta?: AiExecutionMetadata;
  generatedAt: string;
}

export interface CareerState {
  targetCareerId: string | null;
  shortlistedCareerIds: string[];
  exploredCareerIds: string[];
}

export interface DiscoveryOutputs {
  recommendations: CareerRecommendation[];
  recommendationMethodology?: string;
  recommendationAiMeta?: AiExecutionMetadata;
  skillGapAnalyses: Record<string, SkillGapReport>;
  comparisonAnalysis?: CareerComparisonResponse;
  roadmaps?: Record<string, CareerRoadmapResponse>;
  learningPlans?: Record<string, LearningPlanResponse>;
  agentHistory?: CareerAgentTurn[];
  completedActionIds?: string[];
  completedMilestoneTitles?: string[];
  completedProjectTitles?: string[];
  profileDirtySinceLastRecommend: boolean;
}

export interface ModuleProgressState {
  discoverCompleted: boolean;
  onboardingStep: number;
  lastDiscoveryUpdate: string | null;
  futureModules: Record<FutureModuleId, { status: "coming-soon" }>;
}

export interface StudentProfile {
  id: string;
  schemaVersion: number;
  createdAt: string;
  updatedAt: string;
  identity: StudentIdentity;
  discoveryTraits: DiscoveryTraits;
  currentSkills: StudentSkillEntry[];
  careerState: CareerState;
  discoveryOutputs: DiscoveryOutputs;
  moduleProgress: ModuleProgressState;
}

/**
 * Future integration contract for Module 8 (AI Career Agent) and external
 * connectors (MCP tools, n8n workflows, external opportunity APIs).
 */
export interface AgentContextSnapshot {
  profileId: string;
  identity: StudentIdentity;
  targetCareerId: string | null;
  shortlistedCareerIds: string[];
  skills: StudentSkillEntry[];
  discoverCompleted: boolean;
}

export interface IntegrationAdapterPort {
  readonly id: string;
  readonly label: string;
  readonly available: boolean;
}

export const STARTER_SKILLS_BASELINE: StudentSkillEntry[] = [
  { skillId: "c-cpp-basics", name: "C / C++ Basics", category: "programming", proficiency: "none" },
  { skillId: "python-basics", name: "Python Basics", category: "programming", proficiency: "none" },
  { skillId: "html-css-js", name: "HTML / CSS / JavaScript", category: "programming", proficiency: "none" },
  { skillId: "git-github", name: "Git & GitHub", category: "tools-collab", proficiency: "none" },
  { skillId: "dsa-logic", name: "Data Structures & Logic", category: "core-cs", proficiency: "none" },
  { skillId: "sql-databases", name: "SQL & Databases", category: "data-math", proficiency: "none" },
  { skillId: "math-stats", name: "Discrete Math & Probability", category: "data-math", proficiency: "none" },
  { skillId: "linux-cli", name: "Linux & Command Line", category: "core-cs", proficiency: "none" },
  { skillId: "figma-ui", name: "Figma & Interface Design", category: "design-product", proficiency: "none" },
  { skillId: "technical-writing", name: "Technical Writing & Docs", category: "tools-collab", proficiency: "none" },
];

export const SUBJECT_OPTIONS = [
  "Programming Fundamentals",
  "Discrete Math & Logic",
  "Probability & Statistics",
  "Visual Design & Aesthetics",
  "Computer Architecture & OS",
  "Psychology & Human Behavior",
  "Economics & Business Strategy",
  "Physics & Simulation",
] as const;

export const ACTIVITY_OPTIONS = [
  "Building apps or websites people can click",
  "Solving algorithmic puzzles & logic problems",
  "Analyzing datasets to uncover patterns",
  "Sketching interfaces & improving user flows",
  "Setting up servers, automation & developer tools",
  "Breaking things to understand how security works",
  "Leading teams & organizing hackathon pitches",
  "Writing clear guides or explaining tech to peers",
] as const;

export const PROBLEM_FOCUS_OPTIONS = [
  "Consumer Web & Mobile Products",
  "Artificial Intelligence & Automation",
  "Cloud Infrastructure & Reliability",
  "Cybersecurity & Privacy",
  "Developer Tools & Open Source",
  "Interactive Games & Graphics",
  "Product Strategy & Growth",
] as const;

export const TWELVE_MONTH_GOAL_OPTIONS = [
  "Identify a primary career direction and build 2 portfolio projects",
  "Win or place in my first college/national hackathon",
  "Build strong coding & CS fundamentals for sophomore internships",
  "Explore product/design alongside engineering before specializing",
] as const;

export function createDefaultStudentProfile(
  overrides?: Partial<Pick<StudentProfile, "id">>
): StudentProfile {
  const now = new Date().toISOString();
  return {
    id: overrides?.id ?? `student_${Date.now().toString(36)}`,
    schemaVersion: CURRENT_PROFILE_SCHEMA_VERSION,
    createdAt: now,
    updatedAt: now,
    identity: {
      fullName: "",
      degreeProgram: "BTech",
      branch: "Computer Science & Engineering (CSE)",
      academicYear: "1st-year",
      weeklyHoursAvailable: 10,
    },
    discoveryTraits: {
      favoriteSubjects: [],
      naturalActivities: [],
      workStylePreference: "hybrid-builder",
      problemFocus: [],
      collaborationStyle: "small-team",
      twelveMonthGoal: TWELVE_MONTH_GOAL_OPTIONS[0],
    },
    currentSkills: STARTER_SKILLS_BASELINE.map((s) => ({ ...s })),
    careerState: {
      targetCareerId: null,
      shortlistedCareerIds: [],
      exploredCareerIds: [],
    },
    discoveryOutputs: {
      recommendations: [],
      skillGapAnalyses: {},
      profileDirtySinceLastRecommend: false,
    },
    moduleProgress: {
      discoverCompleted: false,
      onboardingStep: 1,
      lastDiscoveryUpdate: null,
      futureModules: {
        roadmap: { status: "coming-soon" },
        learn: { status: "coming-soon" },
        build: { status: "coming-soon" },
        opportunities: { status: "coming-soon" },
        identity: { status: "coming-soon" },
        jobs: { status: "coming-soon" },
        agent: { status: "coming-soon" },
      },
    },
  };
}
