import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  createDefaultStudentProfile,
  type FutureModuleId,
  type StudentProfile,
} from "../domain/types.ts";
import { CAREER_CATALOG, getCareerTrackById } from "../data/careerCatalog.ts";
import type { ProfileRepository } from "../repositories/ProfileRepository.ts";
import { LocalStorageProfileRepository } from "../repositories/LocalStorageProfileRepository.ts";

export type DiscoverSubView = "overview" | "explore" | "compare" | "skill-gaps";

export interface DiscoverNavItem {
  id: DiscoverSubView;
  label: string;
  breadcrumbTitle: string;
}

export const DISCOVER_NAV_ITEMS: DiscoverNavItem[] = [
  { id: "overview", label: "Overview", breadcrumbTitle: "Overview" },
  { id: "explore", label: "Explore", breadcrumbTitle: "Explore Catalog" },
  { id: "compare", label: "Compare", breadcrumbTitle: "Compare Paths" },
  { id: "skill-gaps", label: "Skill Gaps", breadcrumbTitle: "Skill Gaps" },
];

export interface UpcomingModuleItem {
  id: FutureModuleId;
  label: string;
  statusLabel: "Coming Soon";
}

export const UPCOMING_MODULES: UpcomingModuleItem[] = [
  { id: "roadmap", label: "Roadmap", statusLabel: "Coming Soon" },
  { id: "learn", label: "Learn & Upskill", statusLabel: "Coming Soon" },
  { id: "build", label: "Build & Showcase", statusLabel: "Coming Soon" },
  { id: "opportunities", label: "Opportunities", statusLabel: "Coming Soon" },
  { id: "identity", label: "Professional Identity", statusLabel: "Coming Soon" },
  { id: "jobs", label: "Internships & Jobs", statusLabel: "Coming Soon" },
  { id: "agent", label: "AI Career Agent", statusLabel: "Coming Soon" },
];

export interface CareerOSContextValue {
  profile: StudentProfile;
  hasSavedProfile: boolean;
  isHydrated: boolean;
  activeView: DiscoverSubView;
  setActiveView: (view: DiscoverSubView) => void;
  wizardOpen: boolean;
  startOnboarding: () => void;
  openProfileEditor: () => void;
  closeProfileEditor: () => void;
  saveProfile: (nextProfile: StudentProfile) => Promise<StudentProfile>;
  resetProfile: () => Promise<void>;
  exportProfileJson: () => Promise<string>;
  importProfileJson: (rawJson: string) => Promise<StudentProfile>;
  recommendationsLoading: boolean;
  recommendationsError: string | null;
  generateRecommendations: (overrideProfile?: StudentProfile) => Promise<void>;
  pinTargetCareer: (careerId: string) => Promise<void>;
  toggleShortlistCareer: (careerId: string) => Promise<void>;
  markCareerExplored: (careerId: string) => Promise<void>;
  selectedSkillGapCareerId: string;
  setSelectedSkillGapCareerId: (careerId: string) => void;
  openSkillGapsForCareer: (careerId: string) => void;
  skillGapLoading: boolean;
  skillGapError: string | null;
  runSkillGapAnalysis: (careerId: string) => Promise<void>;
  catalogCount: number;
  targetCareerTitle: string | null;
  statusMessage: string | null;
  errorMessage: string | null;
  clearFeedback: () => void;
}

const CareerOSContext = createContext<CareerOSContextValue | null>(null);

async function parseJsonApiResponse<T>(res: Response, fallbackError: string): Promise<T> {
  const rawText = await res.text();
  if (!rawText.trim()) {
    throw new Error(`${fallbackError} (empty response, HTTP ${res.status}).`);
  }

  try {
    return JSON.parse(rawText) as T;
  } catch {
    const contentType = res.headers.get("content-type") ?? "";
    const looksLikeHtml = /^\s*</.test(rawText) || contentType.includes("text/html");
    if (looksLikeHtml) {
      throw new Error(
        `CareerOS API returned HTML instead of JSON (HTTP ${res.status}). Please retry in a moment or verify the backend server is handling /api routes.`
      );
    }
    throw new Error(
      `${fallbackError} (invalid JSON response, HTTP ${res.status}).`
    );
  }
}

export interface CareerOSProviderProps {
  children: ReactNode;
  repository?: ProfileRepository;
}

export function CareerOSProvider({ children, repository }: CareerOSProviderProps) {
  const repo = useMemo(
    () => repository ?? new LocalStorageProfileRepository(),
    [repository]
  );

  const [profile, setProfile] = useState<StudentProfile>(() =>
    createDefaultStudentProfile()
  );
  const [hasSavedProfile, setHasSavedProfile] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const [activeView, setActiveView] = useState<DiscoverSubView>("overview");
  const [wizardOpen, setWizardOpen] = useState(false);
  const [recommendationsLoading, setRecommendationsLoading] = useState(false);
  const [recommendationsError, setRecommendationsError] = useState<string | null>(null);
  const [selectedSkillGapCareerId, setSelectedSkillGapCareerId] = useState<string>(
    () => CAREER_CATALOG[0].id
  );
  const [skillGapLoading, setSkillGapLoading] = useState(false);
  const [skillGapError, setSkillGapError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    repo
      .load()
      .then((loaded) => {
        if (!active) return;
        if (loaded) {
          setProfile(loaded);
          setHasSavedProfile(true);
          setWizardOpen(!loaded.moduleProgress.discoverCompleted);
          setSelectedSkillGapCareerId(
            loaded.careerState.targetCareerId ??
              loaded.careerState.shortlistedCareerIds[0] ??
              loaded.discoveryOutputs.recommendations[0]?.careerId ??
              CAREER_CATALOG[0].id
          );
        } else {
          setProfile(createDefaultStudentProfile());
          setHasSavedProfile(false);
          setWizardOpen(false);
        }
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to load stored profile."
        );
      })
      .finally(() => {
        if (active) setIsHydrated(true);
      });

    return () => {
      active = false;
    };
  }, [repo]);

  const clearFeedback = useCallback(() => {
    setStatusMessage(null);
    setErrorMessage(null);
  }, []);

  const startOnboarding = useCallback(() => {
    setActiveView("overview");
    setWizardOpen(true);
  }, []);

  const openProfileEditor = useCallback(() => {
    setActiveView("overview");
    setWizardOpen(true);
  }, []);

  const closeProfileEditor = useCallback(() => {
    setWizardOpen(false);
  }, []);

  const saveProfile = useCallback(
    async (nextProfile: StudentProfile) => {
      setErrorMessage(null);
      const saved = await repo.save(nextProfile);
      setProfile(saved);
      setHasSavedProfile(true);
      if (saved.moduleProgress.discoverCompleted) {
        setStatusMessage("Student profile saved.");
      }
      return saved;
    },
    [repo]
  );

  const generateRecommendations = useCallback(
    async (overrideProfile?: StudentProfile) => {
      const sourceProfile = overrideProfile ?? profile;
      setRecommendationsLoading(true);
      setRecommendationsError(null);

      try {
        const res = await fetch("/api/discover/recommend", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ profile: sourceProfile }),
        });

        const payload = await parseJsonApiResponse<{
          methodologyNote?: string;
          recommendations?: StudentProfile["discoveryOutputs"]["recommendations"];
          error?: string;
          details?: string[];
        }>(res, "Unable to generate career recommendations");

        if (!res.ok || !Array.isArray(payload.recommendations)) {
          const detailSuffix =
            Array.isArray(payload.details) && payload.details.length > 0
              ? ` (${payload.details.join(" ")})`
              : "";
          throw new Error(
            (payload.error ?? "Unable to generate career recommendations.") + detailSuffix
          );
        }

        const nextProfile: StudentProfile = {
          ...sourceProfile,
          discoveryOutputs: {
            ...sourceProfile.discoveryOutputs,
            recommendations: payload.recommendations,
            recommendationMethodology: payload.methodologyNote,
            profileDirtySinceLastRecommend: false,
          },
        };

        const saved = await repo.save(nextProfile);
        setProfile(saved);
        setHasSavedProfile(true);
        setStatusMessage("Personalized career recommendations updated.");
      } catch (err) {
        setRecommendationsError(
          err instanceof Error
            ? err.message
            : "Failed to generate recommendations. Please retry."
        );
      } finally {
        setRecommendationsLoading(false);
      }
    },
    [profile, repo]
  );

  const pinTargetCareer = useCallback(
    async (careerId: string) => {
      const track = getCareerTrackById(careerId);
      if (!track) return;

      const isAlreadyPinned = profile.careerState.targetCareerId === careerId;
      const nextTarget = isAlreadyPinned ? null : careerId;
      const nextProfile: StudentProfile = {
        ...profile,
        careerState: {
          ...profile.careerState,
          targetCareerId: nextTarget,
        },
      };

      const saved = await repo.save(nextProfile);
      setProfile(saved);
      setHasSavedProfile(true);
      setStatusMessage(
        nextTarget
          ? `Pinned "${track.title}" as your Primary Target Career.`
          : `Unpinned "${track.title}" as target career.`
      );
    },
    [profile, repo]
  );

  const toggleShortlistCareer = useCallback(
    async (careerId: string) => {
      const track = getCareerTrackById(careerId);
      if (!track) return;

      const current = profile.careerState.shortlistedCareerIds;
      const already = current.includes(careerId);
      if (!already && current.length >= 3) {
        setErrorMessage("Shortlist is limited to 3 careers. Remove one from Compare or Explore first.");
        return;
      }

      const nextShortlist = already
        ? current.filter((id) => id !== careerId)
        : [...current, careerId];

      const nextProfile: StudentProfile = {
        ...profile,
        careerState: {
          ...profile.careerState,
          shortlistedCareerIds: nextShortlist,
        },
      };

      const saved = await repo.save(nextProfile);
      setProfile(saved);
      setHasSavedProfile(true);
      setErrorMessage(null);
      setStatusMessage(
        already
          ? `Removed "${track.title}" from comparison shortlist.`
          : `Added "${track.title}" to comparison shortlist (${nextShortlist.length}/3).`
      );
    },
    [profile, repo]
  );

  const markCareerExplored = useCallback(
    async (careerId: string) => {
      if (!getCareerTrackById(careerId)) return;
      if (profile.careerState.exploredCareerIds.includes(careerId)) return;

      const nextProfile: StudentProfile = {
        ...profile,
        careerState: {
          ...profile.careerState,
          exploredCareerIds: [...profile.careerState.exploredCareerIds, careerId],
        },
      };

      const saved = await repo.save(nextProfile);
      setProfile(saved);
      setHasSavedProfile(true);
    },
    [profile, repo]
  );

  const openSkillGapsForCareer = useCallback((careerId: string) => {
    if (getCareerTrackById(careerId)) {
      setSelectedSkillGapCareerId(careerId);
    }
    setSkillGapError(null);
    setActiveView("skill-gaps");
  }, []);

  const runSkillGapAnalysis = useCallback(
    async (careerId: string) => {
      const track = getCareerTrackById(careerId);
      if (!track) return;

      setSelectedSkillGapCareerId(careerId);
      setSkillGapLoading(true);
      setSkillGapError(null);

      try {
        const res = await fetch("/api/discover/skill-gaps", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ profile, careerId }),
        });

        const payload = await parseJsonApiResponse<{
          report?: StudentProfile["discoveryOutputs"]["skillGapAnalyses"][string];
          error?: string;
          details?: string[];
        }>(res, "Unable to complete skill-gap diagnostics");

        if (!res.ok || !payload.report) {
          const detailSuffix =
            Array.isArray(payload.details) && payload.details.length > 0
              ? ` (${payload.details.join(" ")})`
              : "";
          throw new Error(
            (payload.error ?? "Unable to complete skill-gap diagnostics.") + detailSuffix
          );
        }

        const nextProfile: StudentProfile = {
          ...profile,
          discoveryOutputs: {
            ...profile.discoveryOutputs,
            skillGapAnalyses: {
              ...profile.discoveryOutputs.skillGapAnalyses,
              [careerId]: payload.report,
            },
          },
        };

        const saved = await repo.save(nextProfile);
        setProfile(saved);
        setHasSavedProfile(true);
        setStatusMessage(`Skill gap diagnostic updated for "${track.title}".`);
      } catch (err) {
        setSkillGapError(
          err instanceof Error
            ? err.message
            : "Failed to run skill-gap diagnostic. Please retry."
        );
      } finally {
        setSkillGapLoading(false);
      }
    },
    [profile, repo]
  );

  const resetProfile = useCallback(async () => {
    setErrorMessage(null);
    setRecommendationsError(null);
    setSkillGapError(null);
    await repo.reset();
    setProfile(createDefaultStudentProfile());
    setHasSavedProfile(false);
    setWizardOpen(false);
    setSelectedSkillGapCareerId(CAREER_CATALOG[0].id);
    setActiveView("overview");
    setStatusMessage("Local profile reset to defaults.");
  }, [repo]);

  const exportProfileJson = useCallback(async () => {
    setErrorMessage(null);
    const json = await repo.exportJson();
    setStatusMessage("Profile JSON prepared for export.");
    return json;
  }, [repo]);

  const importProfileJson = useCallback(
    async (rawJson: string) => {
      setErrorMessage(null);
      const imported = await repo.importJson(rawJson);
      setProfile(imported);
      setHasSavedProfile(true);
      setWizardOpen(!imported.moduleProgress.discoverCompleted);
      setStatusMessage("Profile JSON imported.");
      return imported;
    },
    [repo]
  );

  const targetCareerTitle = useMemo(() => {
    const track = getCareerTrackById(profile.careerState.targetCareerId);
    return track?.title ?? null;
  }, [profile.careerState.targetCareerId]);

  const value = useMemo<CareerOSContextValue>(
    () => ({
      profile,
      hasSavedProfile,
      isHydrated,
      activeView,
      setActiveView,
      wizardOpen,
      startOnboarding,
      openProfileEditor,
      closeProfileEditor,
      saveProfile,
      resetProfile,
      exportProfileJson,
      importProfileJson,
      recommendationsLoading,
      recommendationsError,
      generateRecommendations,
      pinTargetCareer,
      toggleShortlistCareer,
      markCareerExplored,
      selectedSkillGapCareerId,
      setSelectedSkillGapCareerId,
      openSkillGapsForCareer,
      skillGapLoading,
      skillGapError,
      runSkillGapAnalysis,
      catalogCount: CAREER_CATALOG.length,
      targetCareerTitle,
      statusMessage,
      errorMessage,
      clearFeedback,
    }),
    [
      profile,
      hasSavedProfile,
      isHydrated,
      activeView,
      wizardOpen,
      startOnboarding,
      openProfileEditor,
      closeProfileEditor,
      saveProfile,
      resetProfile,
      exportProfileJson,
      importProfileJson,
      recommendationsLoading,
      recommendationsError,
      generateRecommendations,
      pinTargetCareer,
      toggleShortlistCareer,
      markCareerExplored,
      selectedSkillGapCareerId,
      openSkillGapsForCareer,
      skillGapLoading,
      skillGapError,
      runSkillGapAnalysis,
      targetCareerTitle,
      statusMessage,
      errorMessage,
      clearFeedback,
    ]
  );

  return (
    <CareerOSContext.Provider value={value}>{children}</CareerOSContext.Provider>
  );
}

export function useCareerOS(): CareerOSContextValue {
  const ctx = useContext(CareerOSContext);
  if (!ctx) {
    throw new Error("useCareerOS must be used within a CareerOSProvider.");
  }
  return ctx;
}
