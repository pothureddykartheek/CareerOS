import type {
  DiscoveryTraits,
  StudentIdentity,
  StudentProfile,
  StudentSkillEntry,
} from "./types.ts";

export type StepValidationErrors = Record<string, string>;

export function validateStep1(identity: StudentIdentity): StepValidationErrors {
  const errors: StepValidationErrors = {};

  if (!identity.fullName.trim() || identity.fullName.trim().length < 2) {
    errors.fullName = "Please enter your full name (at least 2 characters).";
  }
  if (!identity.degreeProgram.trim()) {
    errors.degreeProgram = "Please enter your degree program (e.g., BTech).";
  }
  if (!identity.branch.trim()) {
    errors.branch = "Please enter your branch or major.";
  }
  if (
    !Number.isFinite(identity.weeklyHoursAvailable) ||
    identity.weeklyHoursAvailable < 1 ||
    identity.weeklyHoursAvailable > 60
  ) {
    errors.weeklyHoursAvailable = "Enter a realistic study budget between 1 and 60 hours per week.";
  }

  return errors;
}

export function validateStep2(traits: DiscoveryTraits): StepValidationErrors {
  const errors: StepValidationErrors = {};

  if (traits.favoriteSubjects.length === 0) {
    errors.favoriteSubjects = "Select at least 1 favorite subject so we can match your strengths.";
  }
  if (traits.naturalActivities.length === 0) {
    errors.naturalActivities = "Select at least 1 activity you naturally enjoy.";
  }

  return errors;
}

export function validateStep3(_skills: StudentSkillEntry[]): StepValidationErrors {
  return {};
}

export function validateStep4(traits: DiscoveryTraits): StepValidationErrors {
  const errors: StepValidationErrors = {};

  if (traits.problemFocus.length === 0) {
    errors.problemFocus = "Choose at least 1 problem area that interests you.";
  }
  if (!traits.twelveMonthGoal.trim() || traits.twelveMonthGoal.trim().length < 8) {
    errors.twelveMonthGoal = "Select or write a 12-month goal (at least 8 characters).";
  }

  return errors;
}

export function validateOnboardingStep(
  step: number,
  profile: Pick<StudentProfile, "identity" | "discoveryTraits" | "currentSkills">
): StepValidationErrors {
  switch (step) {
    case 1:
      return validateStep1(profile.identity);
    case 2:
      return validateStep2(profile.discoveryTraits);
    case 3:
      return validateStep3(profile.currentSkills);
    case 4:
      return validateStep4(profile.discoveryTraits);
    default:
      return {};
  }
}

export function applyProfileEditsPreservingCareerState(
  existing: StudentProfile,
  draft: {
    identity: StudentIdentity;
    discoveryTraits: DiscoveryTraits;
    currentSkills: StudentSkillEntry[];
  },
  options: {
    completeDiscovery: boolean;
    onboardingStep: number;
  }
): StudentProfile {
  const now = new Date().toISOString();
  const hasExistingRecommendations =
    existing.discoveryOutputs.recommendations.length > 0;

  return {
    ...existing,
    updatedAt: now,
    identity: {
      ...draft.identity,
      fullName: draft.identity.fullName.trim(),
      degreeProgram: draft.identity.degreeProgram.trim(),
      branch: draft.identity.branch.trim(),
    },
    discoveryTraits: {
      ...draft.discoveryTraits,
      favoriteSubjects: [...draft.discoveryTraits.favoriteSubjects],
      naturalActivities: [...draft.discoveryTraits.naturalActivities],
      problemFocus: [...draft.discoveryTraits.problemFocus],
      twelveMonthGoal: draft.discoveryTraits.twelveMonthGoal.trim(),
    },
    currentSkills: draft.currentSkills.map((s) => ({ ...s })),
    // Explicitly preserve shortlist, target career, and explored career history
    careerState: {
      targetCareerId: existing.careerState.targetCareerId,
      shortlistedCareerIds: [...existing.careerState.shortlistedCareerIds],
      exploredCareerIds: [...existing.careerState.exploredCareerIds],
    },
    discoveryOutputs: {
      ...existing.discoveryOutputs,
      profileDirtySinceLastRecommend: hasExistingRecommendations
        ? true
        : existing.discoveryOutputs.profileDirtySinceLastRecommend,
    },
    moduleProgress: {
      ...existing.moduleProgress,
      discoverCompleted:
        options.completeDiscovery || existing.moduleProgress.discoverCompleted,
      onboardingStep: options.onboardingStep,
      lastDiscoveryUpdate: now,
    },
  };
}
