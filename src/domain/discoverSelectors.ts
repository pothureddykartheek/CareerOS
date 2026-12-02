import { CAREER_CATALOG } from "../data/careerCatalog.ts";
import type { CareerDomain, CareerTrack, StudentProfile } from "../domain/types.ts";

export type DomainFilter = "all" | CareerDomain;
export type BeginnerFilter = "all" | "beginner-friendly" | "steeper-ramp";

export function filterCareerCatalog(
  query: string,
  domain: DomainFilter,
  beginnerFilter: BeginnerFilter
): CareerTrack[] {
  const normalizedQuery = query.trim().toLowerCase();

  return CAREER_CATALOG.filter((track) => {
    if (domain !== "all" && track.domain !== domain) {
      return false;
    }
    if (beginnerFilter === "beginner-friendly" && !track.beginnerFriendly) {
      return false;
    }
    if (beginnerFilter === "steeper-ramp" && track.beginnerFriendly) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }

    const haystack = [
      track.title,
      track.tagline,
      track.summary,
      ...track.entryRoles,
      ...track.coreSkills.map((s) => s.name),
    ]
      .join(" ")
      .toLowerCase();

    return haystack.includes(normalizedQuery);
  });
}

export function computeNextShortlist(
  currentShortlist: string[],
  careerId: string,
  maxShortlist = 3
): { nextShortlist: string[]; action: "added" | "removed" | "limit-reached" } {
  if (currentShortlist.includes(careerId)) {
    return {
      nextShortlist: currentShortlist.filter((id) => id !== careerId),
      action: "removed",
    };
  }
  if (currentShortlist.length >= maxShortlist) {
    return {
      nextShortlist: currentShortlist,
      action: "limit-reached",
    };
  }
  return {
    nextShortlist: [...currentShortlist, careerId],
    action: "added",
  };
}

export function resolveDefaultSkillGapCareerId(profile: StudentProfile): string {
  if (profile.careerState.targetCareerId) {
    return profile.careerState.targetCareerId;
  }
  if (profile.careerState.shortlistedCareerIds.length > 0) {
    return profile.careerState.shortlistedCareerIds[0];
  }
  if (profile.discoveryOutputs.recommendations.length > 0) {
    return profile.discoveryOutputs.recommendations[0].careerId;
  }
  return CAREER_CATALOG[0].id;
}
