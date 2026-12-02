import { getCareerTrackById, CAREER_CATALOG } from "../data/careerCatalog.ts";
import { CURATED_LEARNING_CATALOG, type CuratedCatalogEntry } from "../data/learningCatalog.ts";
import { resolveCatalogResourcesByIds } from "./catalogValidation.ts";
import type { StudentProfile, StudentSkillEntry, SkillProficiency, CareerTrack } from "./types.ts";

export interface GraphNode {
  id: string;
  label: string;
  type: "career" | "skill" | "milestone" | "resource" | "project";
  status: "completed" | "in-progress" | "pending" | "target";
  metadata?: string;
  subLabel?: string;
}

export interface GraphLink {
  source: string;
  target: string;
  label?: string;
}

export interface CareerGraphData {
  careerId: string;
  careerTitle: string;
  nodes: GraphNode[];
  links: GraphLink[];
}

export interface ReadinessCategoryScore {
  key: "skills" | "milestones" | "tasks" | "projects" | "preparation";
  title: string;
  score: number; // 0-100
  weight: number; // e.g. 0.30
  weightedScore: number;
  maxScore: number;
  statusText: string;
  missingEvidence: string[];
}

export interface CareerReadinessReport {
  overallScore: number; // 0-100
  targetCareerId: string;
  targetCareerTitle: string;
  categories: ReadinessCategoryScore[];
  summary: string;
  missingEvidenceTotal: string[];
}

export interface NextBestActionItem {
  id: string;
  title: string;
  reason: string;
  estimatedHours: number;
  priority: "high" | "medium" | "low";
  category: "skill" | "milestone" | "project" | "profile";
  relatedSkillId?: string;
  relatedId?: string;
  completed: boolean;
  completionCriteria: string;
}

/**
 * Builds the Connected Career Graph linking target career, required skills,
 * current proficiency, skill gaps, learning resources, and projects.
 */
export function buildConnectedCareerGraph(profile: StudentProfile): CareerGraphData {
  const targetCareerId =
    profile.careerState.targetCareerId ??
    profile.careerState.shortlistedCareerIds[0] ??
    profile.discoveryOutputs.recommendations[0]?.careerId ??
    CAREER_CATALOG[0].id;

  const career = getCareerTrackById(targetCareerId) ?? CAREER_CATALOG[0];
  const skillMap = new Map<string, SkillProficiency>(
    profile.currentSkills.map((s) => [s.skillId, s.proficiency])
  );

  const nodes: GraphNode[] = [];
  const links: GraphLink[] = [];

  // Center node: Target Career
  nodes.push({
    id: `career-${career.id}`,
    label: career.title,
    type: "career",
    status: "target",
    metadata: `${career.domain} · Coding ${career.codingIntensity}/5`,
    subLabel: career.tagline,
  });

  // 1. Required Skills
  career.coreSkills.forEach((req, idx) => {
    const prof = skillMap.get(req.skillId) ?? "none";
    const status = prof === "intermediate" ? "completed" : prof === "beginner" ? "in-progress" : "pending";
    const skillNodeId = `skill-${req.skillId}`;
    nodes.push({
      id: skillNodeId,
      label: req.name,
      type: "skill",
      status,
      metadata: `Level: ${prof.toUpperCase()} (${req.priority})`,
      subLabel: `Category: ${req.category}`,
    });
    links.push({
      source: `career-${career.id}`,
      target: skillNodeId,
      label: `Required (${req.priority})`,
    });
  });

  // 2. Roadmap Milestones (from generated roadmap or fallback track phases)
  const roadmapsObj = profile.discoveryOutputs.roadmaps;
  const roadmapReport = roadmapsObj ? roadmapsObj[career.id] : undefined;
  const milestones = roadmapReport?.phases.flatMap((p) => p.milestones) ?? [
    `Complete core prerequisite modules for ${career.title}`,
    `Build your first 2 starter projects`,
    `Publish code to GitHub & build README portfolio`,
  ];

  milestones.slice(0, 4).forEach((ms, idx) => {
    const msId = `milestone-${career.id}-${idx}`;
    const completedSet = new Set(profile.discoveryOutputs.completedMilestoneTitles ?? []);
    const isCompleted = completedSet.has(ms);
    nodes.push({
      id: msId,
      label: ms,
      type: "milestone",
      status: isCompleted ? "completed" : "pending",
      metadata: `Milestone #${idx + 1}`,
      subLabel: `Roadmap phase objective`,
    });
    links.push({
      source: `career-${career.id}`,
      target: msId,
      label: "Roadmap Step",
    });
  });

  // 3. Learning Resources (resolved or default)
  const resourceIds = career.coreSkills.slice(0, 2).map((_, i) => (i === 0 ? "mdn-web-docs" : "kaggle-learn"));
  const resolvedRes = resolveCatalogResourcesByIds(resourceIds);
  resolvedRes.entries.forEach((res, idx) => {
    const resId = `resource-${res.id}-${idx}`;
    nodes.push({
      id: resId,
      label: res.title,
      type: "resource",
      status: "pending",
      metadata: res.provider,
      subLabel: res.category,
    });
    links.push({
      source: `career-${career.id}`,
      target: resId,
      label: "Learning Source",
    });
  });

  // 4. Practical Projects
  career.firstYearProjects.forEach((proj, idx) => {
    const projId = `project-${career.id}-${idx}`;
    const completedProjects = new Set(profile.discoveryOutputs.completedProjectTitles ?? []);
    const isCompleted = completedProjects.has(proj);
    nodes.push({
      id: projId,
      label: proj,
      type: "project",
      status: isCompleted ? "completed" : "pending",
      metadata: `Practical Project #${idx + 1}`,
      subLabel: `Portfolio Deliverable`,
    });
    links.push({
      source: `career-${career.id}`,
      target: projId,
      label: "Portfolio Target",
    });
  });

  return {
    careerId: career.id,
    careerTitle: career.title,
    nodes,
    links,
  };
}

/**
 * Computes a transparent 0-100 Career Readiness Score based on measurable student progress.
 */
export function computeCareerReadinessScore(profile: StudentProfile): CareerReadinessReport {
  const targetCareerId =
    profile.careerState.targetCareerId ??
    profile.careerState.shortlistedCareerIds[0] ??
    profile.discoveryOutputs.recommendations[0]?.careerId ??
    CAREER_CATALOG[0].id;

  const career = getCareerTrackById(targetCareerId) ?? CAREER_CATALOG[0];
  const skillMap = new Map<string, SkillProficiency>(
    profile.currentSkills.map((s) => [s.skillId, s.proficiency])
  );

  // 1. Required Skills Score (30% weight)
  const requiredSkills = career.coreSkills;
  let totalSkillPoints = 0;
  let noneCount = 0;
  requiredSkills.forEach((req) => {
    const prof = skillMap.get(req.skillId) ?? "none";
    if (prof === "intermediate") totalSkillPoints += 100;
    else if (prof === "beginner") totalSkillPoints += 50;
    else {
      totalSkillPoints += 0;
      noneCount++;
    }
  });
  const skillsScore = requiredSkills.length > 0 ? Math.round(totalSkillPoints / requiredSkills.length) : 50;
  const skillsMissing = noneCount > 0 ? [`${noneCount} required skill(s) currently at 'None' proficiency`] : [];

  // 2. Roadmap Milestones Score (20% weight)
  const roadmapsObj2 = profile.discoveryOutputs.roadmaps;
  const roadmapReport = roadmapsObj2 ? roadmapsObj2[career.id] : undefined;
  const milestones = roadmapReport?.phases.flatMap((p) => p.milestones) ?? [
    `Complete core prerequisite modules for ${career.title}`,
    `Build your first 2 starter projects`,
    `Publish code to GitHub & build README portfolio`,
  ];
  const completedMilestones = new Set(profile.discoveryOutputs.completedMilestoneTitles ?? []);
  const completedMilestoneCount = milestones.filter((m) => completedMilestones.has(m)).length;
  const milestonesScore = milestones.length > 0 ? Math.round((completedMilestoneCount / milestones.length) * 100) : 0;
  const milestonesMissing =
    milestones.length - completedMilestoneCount > 0
      ? [`${milestones.length - completedMilestoneCount} roadmap milestone(s) pending completion`]
      : [];

  // 3. Learning Activity / Tasks Score (20% weight)
  const actions = generateNextBestActions(profile);
  const completedActionIds = new Set(profile.discoveryOutputs.completedActionIds ?? []);
  const completedActionCount = actions.filter((a) => completedActionIds.has(a.id)).length;
  const tasksScore = actions.length > 0 ? Math.round((completedActionCount / actions.length) * 100) : 50;
  const tasksMissing =
    actions.length - completedActionCount > 0
      ? [`${actions.length - completedActionCount} recommended next action(s) uncompleted`]
      : [];

  // 4. Practical Projects Score (15% weight)
  const projects = career.firstYearProjects;
  const completedProjects = new Set(profile.discoveryOutputs.completedProjectTitles ?? []);
  const completedProjectCount = projects.filter((p) => completedProjects.has(p)).length;
  const projectsScore = projects.length > 0 ? Math.round((completedProjectCount / projects.length) * 100) : 0;
  const projectsMissing =
    projects.length - completedProjectCount > 0
      ? [`${projects.length - completedProjectCount} practical project(s) not yet built`]
      : [];

  // 5. Professional Preparation / Profile Score (15% weight)
  let prepPoints = 0;
  const prepMissing: string[] = [];
  if (profile.identity.fullName.trim().length > 0) prepPoints += 25;
  else prepMissing.push("Student full name not specified in profile");

  if (profile.discoveryTraits.twelveMonthGoal.trim().length > 0) prepPoints += 25;
  else prepMissing.push("12-month career goal not set");

  if (profile.identity.weeklyHoursAvailable >= 5) prepPoints += 25;
  else prepMissing.push("Weekly study hours set below recommended 5 hrs/week");

  if (profile.careerState.targetCareerId) prepPoints += 25;
  else prepMissing.push("Primary target career not pinned");

  const preparationScore = prepPoints;

  // Compute weighted sum
  const weights = {
    skills: 0.30,
    milestones: 0.20,
    tasks: 0.20,
    projects: 0.15,
    preparation: 0.15,
  };

  const categories: ReadinessCategoryScore[] = [
    {
      key: "skills",
      title: "Required Skill Proficiency",
      score: skillsScore,
      weight: weights.skills,
      weightedScore: Math.round(skillsScore * weights.skills),
      maxScore: Math.round(100 * weights.skills),
      statusText: skillsScore >= 70 ? "Strong skill foundation" : skillsScore >= 40 ? "Moderate skill progress" : "Early skill baseline",
      missingEvidence: skillsMissing,
    },
    {
      key: "milestones",
      title: "Roadmap Milestones",
      score: milestonesScore,
      weight: weights.milestones,
      weightedScore: Math.round(milestonesScore * weights.milestones),
      maxScore: Math.round(100 * weights.milestones),
      statusText: milestonesScore >= 70 ? "Milestones on track" : milestonesScore > 0 ? "In progress" : "Not started",
      missingEvidence: milestonesMissing,
    },
    {
      key: "tasks",
      title: "Learning Activity & Tasks",
      score: tasksScore,
      weight: weights.tasks,
      weightedScore: Math.round(tasksScore * weights.tasks),
      maxScore: Math.round(100 * weights.tasks),
      statusText: tasksScore >= 70 ? "High task completion" : "Actions pending",
      missingEvidence: tasksMissing,
    },
    {
      key: "projects",
      title: "Practical Projects",
      score: projectsScore,
      weight: weights.projects,
      weightedScore: Math.round(projectsScore * weights.projects),
      maxScore: Math.round(100 * weights.projects),
      statusText: projectsScore >= 70 ? "Portfolio projects built" : "Projects in queue",
      missingEvidence: projectsMissing,
    },
    {
      key: "preparation",
      title: "Professional Preparation",
      score: preparationScore,
      weight: weights.preparation,
      weightedScore: Math.round(preparationScore * weights.preparation),
      maxScore: Math.round(100 * preparationScore * weights.preparation > 0 ? 100 * weights.preparation : 15),
      statusText: preparationScore >= 75 ? "Profile fully configured" : "Profile setup incomplete",
      missingEvidence: prepMissing,
    },
  ];

  const overallScore = categories.reduce((acc, cat) => acc + cat.weightedScore, 0);
  const missingEvidenceTotal = categories.flatMap((c) => c.missingEvidence);

  let summary = `Readiness score of ${overallScore}/100 for ${career.title}. Focus on closing skill gaps and building practical projects to increase readiness.`;
  if (overallScore >= 75) {
    summary = `Excellent readiness (${overallScore}/100) for ${career.title}! You are well-positioned for internships and advanced project work.`;
  } else if (overallScore >= 45) {
    summary = `Solid steady progress (${overallScore}/100) toward ${career.title}. Complete remaining milestone tasks and foundational skills to advance.`;
  }

  return {
    overallScore,
    targetCareerId: career.id,
    targetCareerTitle: career.title,
    categories,
    summary,
    missingEvidenceTotal,
  };
}

/**
 * Generates personalized Next Best Actions based on target career, skill gaps,
 * incomplete milestones, and weekly study hours.
 */
export function generateNextBestActions(profile: StudentProfile): NextBestActionItem[] {
  const targetCareerId =
    profile.careerState.targetCareerId ??
    profile.careerState.shortlistedCareerIds[0] ??
    profile.discoveryOutputs.recommendations[0]?.careerId ??
    CAREER_CATALOG[0].id;

  const career = getCareerTrackById(targetCareerId) ?? CAREER_CATALOG[0];
  const skillMap = new Map<string, SkillProficiency>(
    profile.currentSkills.map((s) => [s.skillId, s.proficiency])
  );

  const actions: NextBestActionItem[] = [];
  const completedIds = new Set(profile.discoveryOutputs.completedActionIds ?? []);

  // 1. Check if target career is pinned
  if (!profile.careerState.targetCareerId) {
    actions.push({
      id: "action-pin-target",
      title: `Pin your Primary Target Career (${career.title})`,
      reason: "Locking in your primary target career aligns all downstream modules, roadmaps, and AI recommendations.",
      estimatedHours: 1,
      priority: "high",
      category: "profile",
      completed: completedIds.has("action-pin-target"),
      completionCriteria: "Select and confirm your primary target career in the Overview tab.",
    });
  }

  // 2. Find core skills at 'none' proficiency
  const missingSkills = career.coreSkills.filter((s) => (skillMap.get(s.skillId) ?? "none") === "none");
  if (missingSkills.length > 0) {
    const topMissing = missingSkills[0];
    actions.push({
      id: `action-skill-${topMissing.skillId}`,
      title: `Build baseline proficiency in ${topMissing.name}`,
      reason: `${topMissing.name} is a ${topMissing.priority} prerequisite for ${career.title}.`,
      estimatedHours: Math.min(profile.identity.weeklyHoursAvailable, 4),
      priority: topMissing.priority === "foundation" ? "high" : "medium",
      category: "skill",
      relatedSkillId: topMissing.skillId,
      completed: completedIds.has(`action-skill-${topMissing.skillId}`),
      completionCriteria: `Complete introductory exercises and update your proficiency to Beginner or Intermediate.`,
    });
  }

  // 3. First practical project
  if (career.firstYearProjects.length > 0) {
    const proj = career.firstYearProjects[0];
    const completedProjects = new Set(profile.discoveryOutputs.completedProjectTitles ?? []);
    const isProjDone = completedProjects.has(proj);
    if (!isProjDone) {
      actions.push({
        id: `action-project-${career.id}-0`,
        title: `Start Practical Project: ${proj}`,
        reason: "Hands-on projects are the single highest-signal credential for college recruiters and internship interviewers.",
        estimatedHours: Math.min(profile.identity.weeklyHoursAvailable * 2, 8),
        priority: "high",
        category: "project",
        completed: completedIds.has(`action-project-${career.id}-0`),
        completionCriteria: "Complete prototype implementation and publish repository to GitHub.",
      });
    }
  }

  // 4. Roadmap milestone task
  actions.push({
    id: `action-roadmap-${career.id}-1`,
    title: `Complete Week 1–2 Roadmap Milestones for ${career.title}`,
    reason: "Structured pacing ensures steady accumulation of technical competence without burnout.",
    estimatedHours: Math.max(2, Math.round(profile.identity.weeklyHoursAvailable / 2)),
    priority: "medium",
    category: "milestone",
    completed: completedIds.has(`action-roadmap-${career.id}-1`),
    completionCriteria: "Review phase deliverables and verify completion checklist.",
  });

  return actions;
}
