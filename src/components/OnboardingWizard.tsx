import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Save, X } from "lucide-react";
import {
  ACTIVITY_OPTIONS,
  PROBLEM_FOCUS_OPTIONS,
  SUBJECT_OPTIONS,
  TWELVE_MONTH_GOAL_OPTIONS,
  type AcademicYear,
  type CollaborationStyle,
  type SkillProficiency,
  type StudentProfile,
  type WorkStylePreference,
} from "../domain/types.ts";
import {
  applyProfileEditsPreservingCareerState,
  validateOnboardingStep,
  type StepValidationErrors,
} from "../domain/onboardingValidation.ts";
import { useCareerOS } from "../context/CareerOSContext.tsx";

const STEP_META = [
  { step: 1, title: "Academic Foundation" },
  { step: 2, title: "Subjects & Interests" },
  { step: 3, title: "Skills Baseline" },
  { step: 4, title: "Work Style & Goals" },
] as const;

const ACADEMIC_YEARS: { value: AcademicYear; label: string }[] = [
  { value: "1st-year", label: "1st Year (Freshman)" },
  { value: "2nd-year", label: "2nd Year (Sophomore)" },
  { value: "3rd-year", label: "3rd Year (Junior)" },
  { value: "4th-year", label: "4th Year (Senior)" },
  { value: "graduate", label: "Graduate / Postgrad" },
];

const PROFICIENCY_OPTIONS: { value: SkillProficiency; label: string }[] = [
  { value: "none", label: "Unfamiliar" },
  { value: "beginner", label: "Learning" },
  { value: "intermediate", label: "Comfortable" },
];

const WORK_STYLE_OPTIONS: {
  value: WorkStylePreference;
  label: string;
  description: string;
}[] = [
  {
    value: "deep-technical",
    label: "Deep Technical Systems",
    description: "Enjoy backend logic, architecture, algorithms, or low-level engineering.",
  },
  {
    value: "user-facing-product",
    label: "User-Facing Product & Design",
    description: "Enjoy visual interfaces, user experience, and product decisions.",
  },
  {
    value: "research-analytical",
    label: "Data & Analytical Discovery",
    description: "Enjoy working with datasets, math, modeling, and empirical testing.",
  },
  {
    value: "hybrid-builder",
    label: "Hybrid End-to-End Builder",
    description: "Enjoy combining code, product thinking, and rapid prototyping.",
  },
];

const COLLABORATION_OPTIONS: {
  value: CollaborationStyle;
  label: string;
}[] = [
  { value: "independent-maker", label: "Independent focus time" },
  { value: "small-team", label: "Small builder squad (2–4)" },
  { value: "cross-functional-lead", label: "Cross-functional team lead" },
];

function toggleArrayItem(items: string[], target: string): string[] {
  return items.includes(target)
    ? items.filter((item) => item !== target)
    : [...items, target];
}

export function OnboardingWizard() {
  const {
    profile,
    saveProfile,
    closeProfileEditor,
  } = useCareerOS();

  const isEditingCompleted = profile.moduleProgress.discoverCompleted;
  const initialStep = isEditingCompleted
    ? 1
    : Math.min(Math.max(profile.moduleProgress.onboardingStep || 1, 1), 4);

  const [step, setStep] = useState<number>(initialStep);
  const [draft, setDraft] = useState<StudentProfile>(() => ({
    ...profile,
    identity: { ...profile.identity },
    discoveryTraits: {
      ...profile.discoveryTraits,
      favoriteSubjects: [...profile.discoveryTraits.favoriteSubjects],
      naturalActivities: [...profile.discoveryTraits.naturalActivities],
      problemFocus: [...profile.discoveryTraits.problemFocus],
    },
    currentSkills: profile.currentSkills.map((s) => ({ ...s })),
  }));
  const [errors, setErrors] = useState<StepValidationErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setErrors({});
    setSaveError(null);
  }, [step]);

  async function handleNext() {
    const validationErrors = validateOnboardingStep(step, draft);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setSaving(true);
    setSaveError(null);
    try {
      const nextStep = Math.min(step + 1, 4);
      const updated = applyProfileEditsPreservingCareerState(
        profile,
        {
          identity: draft.identity,
          discoveryTraits: draft.discoveryTraits,
          currentSkills: draft.currentSkills,
        },
        {
          completeDiscovery: isEditingCompleted,
          onboardingStep: nextStep,
        }
      );
      await saveProfile(updated);
      setStep(nextStep);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to save progress.");
    } finally {
      setSaving(false);
    }
  }

  async function handleComplete() {
    const validationErrors = validateOnboardingStep(4, draft);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setSaving(true);
    setSaveError(null);
    try {
      const completed = applyProfileEditsPreservingCareerState(
        profile,
        {
          identity: draft.identity,
          discoveryTraits: draft.discoveryTraits,
          currentSkills: draft.currentSkills,
        },
        {
          completeDiscovery: true,
          onboardingStep: 4,
        }
      );
      await saveProfile(completed);
      closeProfileEditor();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to save profile.");
    } finally {
      setSaving(false);
    }
  }

  function handleBack() {
    if (step > 1) {
      setStep(step - 1);
    }
  }

  function updateSkillProficiency(skillId: string, proficiency: SkillProficiency) {
    setDraft((prev) => ({
      ...prev,
      currentSkills: prev.currentSkills.map((s) =>
        s.skillId === skillId ? { ...s, proficiency } : s
      ),
    }));
  }

  const skillCounts = draft.currentSkills.reduce(
    (acc, skill) => {
      acc[skill.proficiency] += 1;
      return acc;
    },
    { none: 0, beginner: 0, intermediate: 0 }
  );

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-800 bg-[#111B2E] p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800/80 pb-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className="text-[#8B5CF6] font-medium">
                {isEditingCompleted ? "Edit Student Profile" : "Guided Discovery Onboarding"}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">Step {step} of 4</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              {STEP_META[step - 1].title}
            </h1>
          </div>

          {isEditingCompleted && (
            <button
              type="button"
              onClick={closeProfileEditor}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-700 bg-[#080E1A] hover:bg-slate-800 text-xs font-medium text-slate-300 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-[#3B82F6]"
            >
              <X className="w-4 h-4" />
              <span>Cancel Edit</span>
            </button>
          )}
        </div>

        {/* Stepper progress indicator */}
        <ol
          aria-label="Onboarding steps"
          className="grid grid-cols-2 sm:grid-cols-4 gap-2"
        >
          {STEP_META.map((item) => {
            const isCurrent = item.step === step;
            const isPast = item.step < step;
            const canJump = isEditingCompleted || item.step < step;

            return (
              <li key={item.step}>
                <button
                  type="button"
                  disabled={!canJump}
                  onClick={() => canJump && setStep(item.step)}
                  className={`w-full text-left rounded-lg border px-3 py-2.5 transition-colors ${
                    isCurrent
                      ? "border-[#3B82F6] bg-[#3B82F6]/12 text-white"
                      : isPast
                        ? "border-slate-700 bg-[#080E1A] text-slate-200 hover:border-slate-600 cursor-pointer"
                        : isEditingCompleted
                          ? "border-slate-800 bg-[#080E1A] text-slate-400 hover:border-slate-700 cursor-pointer"
                          : "border-slate-800/80 bg-[#080E1A]/60 text-slate-500 cursor-not-allowed"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono tabular-nums">0{item.step}</span>
                    {isPast && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  </div>
                  <div className="mt-1 text-xs font-medium truncate">{item.title}</div>
                </button>
              </li>
            );
          })}
        </ol>

        {saveError && (
          <div
            role="alert"
            className="rounded-lg border border-rose-500/35 bg-rose-950/35 px-4 py-3 text-sm text-rose-200"
          >
            {saveError}
          </div>
        )}

        {/* Step 1: Academic Foundation */}
        {step === 1 && (
          <div className="space-y-5 pt-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-2">
                <label htmlFor="fullName" className="block text-sm font-medium text-slate-200">
                  Full Name <span className="text-rose-400">*</span>
                </label>
                <input
                  id="fullName"
                  type="text"
                  value={draft.identity.fullName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraft((p) => ({ ...p, identity: { ...p.identity, fullName: val } }));
                    if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: "" }));
                  }}
                  placeholder="e.g., Aarav Sharma"
                  aria-invalid={Boolean(errors.fullName)}
                  className="w-full min-h-[44px] rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#3B82F6] focus:outline-none"
                />
                {errors.fullName && (
                  <p role="alert" className="text-xs text-rose-400">
                    {errors.fullName}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label htmlFor="academicYear" className="block text-sm font-medium text-slate-200">
                  Academic Year
                </label>
                <select
                  id="academicYear"
                  value={draft.identity.academicYear}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      identity: { ...p.identity, academicYear: e.target.value as AcademicYear },
                    }))
                  }
                  className="w-full min-h-[44px] rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2 text-sm text-white focus:border-[#3B82F6] focus:outline-none"
                >
                  {ACADEMIC_YEARS.map((yr) => (
                    <option key={yr.value} value={yr.value}>
                      {yr.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label htmlFor="degreeProgram" className="block text-sm font-medium text-slate-200">
                  Degree Program <span className="text-rose-400">*</span>
                </label>
                <input
                  id="degreeProgram"
                  type="text"
                  value={draft.identity.degreeProgram}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraft((p) => ({ ...p, identity: { ...p.identity, degreeProgram: val } }));
                    if (errors.degreeProgram) setErrors((prev) => ({ ...prev, degreeProgram: "" }));
                  }}
                  placeholder="e.g., BTech"
                  aria-invalid={Boolean(errors.degreeProgram)}
                  className="w-full min-h-[44px] rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#3B82F6] focus:outline-none"
                />
                {errors.degreeProgram && (
                  <p role="alert" className="text-xs text-rose-400">
                    {errors.degreeProgram}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label htmlFor="branch" className="block text-sm font-medium text-slate-200">
                  Branch / Stream <span className="text-rose-400">*</span>
                </label>
                <input
                  id="branch"
                  type="text"
                  value={draft.identity.branch}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraft((p) => ({ ...p, identity: { ...p.identity, branch: val } }));
                    if (errors.branch) setErrors((prev) => ({ ...prev, branch: "" }));
                  }}
                  placeholder="e.g., Computer Science & Engineering (CSE)"
                  aria-invalid={Boolean(errors.branch)}
                  className="w-full min-h-[44px] rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#3B82F6] focus:outline-none"
                />
                {errors.branch && (
                  <p role="alert" className="text-xs text-rose-400">
                    {errors.branch}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2 max-w-md">
              <div className="flex items-center justify-between gap-4">
                <label htmlFor="weeklyHours" className="text-sm font-medium text-slate-200">
                  Weekly Hours Available Outside Classes
                </label>
                <span className="text-sm font-mono tabular-nums text-[#3B82F6]">
                  {draft.identity.weeklyHoursAvailable} hrs/wk
                </span>
              </div>
              <input
                id="weeklyHours"
                type="number"
                min={1}
                max={60}
                value={draft.identity.weeklyHoursAvailable}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setDraft((p) => ({
                    ...p,
                    identity: { ...p.identity, weeklyHoursAvailable: Number.isNaN(val) ? 0 : val },
                  }));
                  if (errors.weeklyHoursAvailable) {
                    setErrors((prev) => ({ ...prev, weeklyHoursAvailable: "" }));
                  }
                }}
                aria-invalid={Boolean(errors.weeklyHoursAvailable)}
                className="w-full min-h-[44px] rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2 text-sm font-mono tabular-nums text-white focus:border-[#3B82F6] focus:outline-none"
              />
              {errors.weeklyHoursAvailable && (
                <p role="alert" className="text-xs text-rose-400">
                  {errors.weeklyHoursAvailable}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Step 2: Subjects & Interests */}
        {step === 2 && (
          <div className="space-y-6 pt-2">
            <fieldset className="space-y-3">
              <legend className="text-sm font-medium text-slate-200">
                Favorite Academic Subjects <span className="text-rose-400">*</span>
              </legend>
              <p className="text-xs text-slate-400">
                Pick the classes or topics you naturally lean toward.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SUBJECT_OPTIONS.map((subject) => {
                  const selected = draft.discoveryTraits.favoriteSubjects.includes(subject);
                  return (
                    <button
                      key={subject}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        setDraft((p) => ({
                          ...p,
                          discoveryTraits: {
                            ...p.discoveryTraits,
                            favoriteSubjects: toggleArrayItem(
                              p.discoveryTraits.favoriteSubjects,
                              subject
                            ),
                          },
                        }));
                        if (errors.favoriteSubjects) {
                          setErrors((prev) => ({ ...prev, favoriteSubjects: "" }));
                        }
                      }}
                      className={`min-h-[44px] flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                        selected
                          ? "border-[#3B82F6] bg-[#3B82F6]/15 text-white"
                          : "border-slate-800 bg-[#080E1A] text-slate-300 hover:border-slate-700"
                      }`}
                    >
                      <span>{subject}</span>
                      {selected && <Check className="w-4 h-4 text-[#3B82F6] shrink-0" />}
                    </button>
                  );
                })}
              </div>
              {errors.favoriteSubjects && (
                <p role="alert" className="text-xs text-rose-400">
                  {errors.favoriteSubjects}
                </p>
              )}
            </fieldset>

            <fieldset className="space-y-3 border-t border-slate-800/80 pt-5">
              <legend className="text-sm font-medium text-slate-200">
                Activities You Naturally Enjoy <span className="text-rose-400">*</span>
              </legend>
              <p className="text-xs text-slate-400">
                Select what energizes you when working on a project or assignment.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {ACTIVITY_OPTIONS.map((activity) => {
                  const selected = draft.discoveryTraits.naturalActivities.includes(activity);
                  return (
                    <button
                      key={activity}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        setDraft((p) => ({
                          ...p,
                          discoveryTraits: {
                            ...p.discoveryTraits,
                            naturalActivities: toggleArrayItem(
                              p.discoveryTraits.naturalActivities,
                              activity
                            ),
                          },
                        }));
                        if (errors.naturalActivities) {
                          setErrors((prev) => ({ ...prev, naturalActivities: "" }));
                        }
                      }}
                      className={`min-h-[44px] flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                        selected
                          ? "border-[#3B82F6] bg-[#3B82F6]/15 text-white"
                          : "border-slate-800 bg-[#080E1A] text-slate-300 hover:border-slate-700"
                      }`}
                    >
                      <span>{activity}</span>
                      {selected && <Check className="w-4 h-4 text-[#3B82F6] shrink-0" />}
                    </button>
                  );
                })}
              </div>
              {errors.naturalActivities && (
                <p role="alert" className="text-xs text-rose-400">
                  {errors.naturalActivities}
                </p>
              )}
            </fieldset>
          </div>
        )}

        {/* Step 3: Current Skills Baseline */}
        {step === 3 && (
          <div className="space-y-5 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span>Rate your honest starting comfort level. Beginners are expected to have Unfamiliar skills.</span>
              <span className="font-mono tabular-nums text-slate-300">
                Comfortable: {skillCounts.intermediate} · Learning: {skillCounts.beginner} · Unfamiliar: {skillCounts.none}
              </span>
            </div>

            <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-[#080E1A]">
              {draft.currentSkills.map((skill) => (
                <div
                  key={skill.skillId}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white">{skill.name}</div>
                    <div className="text-xs text-slate-400">{skill.category}</div>
                  </div>

                  <div
                    role="group"
                    aria-label={`${skill.name} proficiency`}
                    className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#111B2E] border border-slate-800 shrink-0"
                  >
                    {PROFICIENCY_OPTIONS.map((opt) => {
                      const active = skill.proficiency === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          aria-pressed={active}
                          onClick={() => updateSkillProficiency(skill.skillId, opt.value)}
                          className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? "bg-[#3B82F6] text-white"
                              : "text-slate-400 hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Step 4: Work Style & Goals */}
        {step === 4 && (
          <div className="space-y-6 pt-2">
            <fieldset className="space-y-3">
              <legend className="text-sm font-medium text-slate-200">
                Preferred Work Style
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {WORK_STYLE_OPTIONS.map((opt) => {
                  const selected = draft.discoveryTraits.workStylePreference === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          discoveryTraits: { ...p.discoveryTraits, workStylePreference: opt.value },
                        }))
                      }
                      className={`rounded-lg border p-4 text-left space-y-1 transition-colors cursor-pointer ${
                        selected
                          ? "border-[#3B82F6] bg-[#3B82F6]/15 text-white"
                          : "border-slate-800 bg-[#080E1A] text-slate-300 hover:border-slate-700"
                      }`}
                    >
                      <div className="text-sm font-medium text-white">{opt.label}</div>
                      <div className="text-xs text-slate-400">{opt.description}</div>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className="space-y-3 border-t border-slate-800/80 pt-5">
              <legend className="text-sm font-medium text-slate-200">
                Problem Focus Areas <span className="text-rose-400">*</span>
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {PROBLEM_FOCUS_OPTIONS.map((focus) => {
                  const selected = draft.discoveryTraits.problemFocus.includes(focus);
                  return (
                    <button
                      key={focus}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        setDraft((p) => ({
                          ...p,
                          discoveryTraits: {
                            ...p.discoveryTraits,
                            problemFocus: toggleArrayItem(p.discoveryTraits.problemFocus, focus),
                          },
                        }));
                        if (errors.problemFocus) {
                          setErrors((prev) => ({ ...prev, problemFocus: "" }));
                        }
                      }}
                      className={`min-h-[44px] flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                        selected
                          ? "border-[#3B82F6] bg-[#3B82F6]/15 text-white"
                          : "border-slate-800 bg-[#080E1A] text-slate-300 hover:border-slate-700"
                      }`}
                    >
                      <span>{focus}</span>
                      {selected && <Check className="w-4 h-4 text-[#3B82F6] shrink-0" />}
                    </button>
                  );
                })}
              </div>
              {errors.problemFocus && (
                <p role="alert" className="text-xs text-rose-400">
                  {errors.problemFocus}
                </p>
              )}
            </fieldset>

            <fieldset className="space-y-3 border-t border-slate-800/80 pt-5">
              <legend className="text-sm font-medium text-slate-200">
                Collaboration Preference
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {COLLABORATION_OPTIONS.map((opt) => {
                  const selected = draft.discoveryTraits.collaborationStyle === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          discoveryTraits: { ...p.discoveryTraits, collaborationStyle: opt.value },
                        }))
                      }
                      className={`min-h-[44px] rounded-lg border px-4 py-2.5 text-sm font-medium text-left transition-colors cursor-pointer ${
                        selected
                          ? "border-[#3B82F6] bg-[#3B82F6]/15 text-white"
                          : "border-slate-800 bg-[#080E1A] text-slate-300 hover:border-slate-700"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="space-y-3 border-t border-slate-800/80 pt-5">
              <label htmlFor="twelveMonthGoal" className="block text-sm font-medium text-slate-200">
                Primary 12-Month Goal <span className="text-rose-400">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {TWELVE_MONTH_GOAL_OPTIONS.map((preset) => {
                  const active = draft.discoveryTraits.twelveMonthGoal === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setDraft((p) => ({
                          ...p,
                          discoveryTraits: { ...p.discoveryTraits, twelveMonthGoal: preset },
                        }));
                        if (errors.twelveMonthGoal) {
                          setErrors((prev) => ({ ...prev, twelveMonthGoal: "" }));
                        }
                      }}
                      className={`min-h-[44px] rounded-lg border px-3.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                        active
                          ? "border-[#8B5CF6] bg-[#8B5CF6]/15 text-white"
                          : "border-slate-800 bg-[#080E1A] text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
              <input
                id="twelveMonthGoal"
                type="text"
                value={draft.discoveryTraits.twelveMonthGoal}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraft((p) => ({
                    ...p,
                    discoveryTraits: { ...p.discoveryTraits, twelveMonthGoal: val },
                  }));
                  if (errors.twelveMonthGoal) {
                    setErrors((prev) => ({ ...prev, twelveMonthGoal: "" }));
                  }
                }}
                aria-invalid={Boolean(errors.twelveMonthGoal)}
                className="w-full min-h-[44px] rounded-lg border border-slate-700 bg-[#080E1A] px-3.5 py-2 text-sm text-white focus:border-[#3B82F6] focus:outline-none"
              />
              {errors.twelveMonthGoal && (
                <p role="alert" className="text-xs text-rose-400">
                  {errors.twelveMonthGoal}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Footer Back / Continue controls */}
        <div className="flex items-center justify-between gap-4 border-t border-slate-800/80 pt-5">
          <button
            type="button"
            onClick={handleBack}
            disabled={step === 1 || saving}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-700 bg-[#080E1A] hover:bg-slate-800 disabled:opacity-40 text-sm font-medium text-slate-200 transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          {step < 4 ? (
            <button
              type="button"
              onClick={handleNext}
              disabled={saving}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#3B82F6] hover:bg-blue-500 disabled:opacity-60 text-sm font-medium text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>{saving ? "Saving..." : "Save & Continue"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleComplete}
              disabled={saving}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#3B82F6] hover:bg-blue-500 disabled:opacity-60 text-sm font-medium text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>
                {saving
                  ? "Saving..."
                  : isEditingCompleted
                    ? "Save Profile Changes"
                    : "Complete Onboarding"}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
