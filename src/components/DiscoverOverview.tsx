import { useEffect, useRef } from "react";
import {
  AlertTriangle,
  Check,
  Info,
  Pencil,
  Pin,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { CAREER_DOMAIN_LABELS, getCareerTrackById } from "../data/careerCatalog.ts";
import { useCareerOS } from "../context/CareerOSContext.tsx";
import { AiProvenanceBanner } from "./AiProvenanceBanner.tsx";

export function DiscoverOverview() {
  const {
    profile,
    openProfileEditor,
    targetCareerTitle,
    recommendationsLoading,
    recommendationsError,
    generateRecommendations,
    pinTargetCareer,
  } = useCareerOS();

  const autoTriggeredRef = useRef(false);
  const {
    recommendations,
    recommendationMethodology,
    recommendationAiMeta,
    profileDirtySinceLastRecommend,
  } = profile.discoveryOutputs;

  useEffect(() => {
    if (
      !autoTriggeredRef.current &&
      profile.moduleProgress.discoverCompleted &&
      recommendations.length === 0 &&
      !recommendationsLoading &&
      !recommendationsError
    ) {
      autoTriggeredRef.current = true;
      void generateRecommendations();
    }
  }, [
    profile.moduleProgress.discoverCompleted,
    recommendations.length,
    recommendationsLoading,
    recommendationsError,
    generateRecommendations,
  ]);

  return (
    <div className="space-y-6">
      {/* Student Profile Summary Header */}
      <section className="rounded-xl border border-slate-800 bg-[#111B2E] p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800/80 pb-5">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="text-[#8B5CF6] font-medium">Discover Overview</span>
              <span aria-hidden="true">·</span>
              <span>{profile.identity.degreeProgram}</span>
              <span aria-hidden="true">·</span>
              <span>{profile.identity.academicYear}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {profile.identity.weeklyHoursAvailable} hrs/wk
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Career Recommendations for {profile.identity.fullName}
            </h1>
            <p className="text-sm text-slate-400">
              Target Career:{" "}
              <span className="text-slate-200 font-medium">
                {targetCareerTitle ?? "Not pinned yet — choose your primary direction below"}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={openProfileEditor}
              className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-700 bg-[#080E1A] hover:bg-[#17233B] text-sm font-medium text-slate-200 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-[#3B82F6]"
            >
              <Pencil className="w-4 h-4 text-slate-400" />
              <span>Edit Profile</span>
            </button>

            <button
              type="button"
              onClick={() => generateRecommendations()}
              disabled={recommendationsLoading}
              className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-blue-500 disabled:opacity-60 text-sm font-medium text-white transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]"
            >
              <RefreshCw
                className={`w-4 h-4 ${recommendationsLoading ? "animate-spin" : ""}`}
              />
              <span>
                {recommendationsLoading
                  ? "Analyzing Profile..."
                  : recommendations.length > 0
                    ? "Refresh Matches"
                    : "Generate Matches"}
              </span>
            </button>
          </div>
        </div>

        {/* Profile Updated Banner */}
        {profileDirtySinceLastRecommend && !recommendationsLoading && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-950/25 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-200">
            <span>
              Your profile changed since these recommendations were generated. Refresh matches to
              update your alignment analysis.
            </span>
            <button
              type="button"
              onClick={() => generateRecommendations()}
              className="min-h-[36px] px-3 py-1.5 rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/30 text-xs font-medium text-amber-100 whitespace-nowrap cursor-pointer"
            >
              Update Matches Now
            </button>
          </div>
        )}

        {/* Score Methodology & Limitation Disclosure */}
        {recommendationMethodology && (
          <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-4 flex items-start gap-3">
            <Info className="w-4 h-4 text-[#8B5CF6] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1 text-xs leading-relaxed">
              <div className="font-medium text-slate-200">
                How Exploratory Match Scores Work (and Their Limits)
              </div>
              <p className="text-slate-400">{recommendationMethodology}</p>
            </div>
          </div>
        )}

        <AiProvenanceBanner
          aiMeta={recommendationAiMeta}
          onRetry={() => generateRecommendations()}
          loading={recommendationsLoading}
        />
      </section>

      {/* Error State with Explicit Retry */}
      {recommendationsError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/35 bg-rose-950/30 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-rose-100">
                Could Not Generate Career Matches
              </h2>
              <p className="text-sm text-rose-200/90">{recommendationsError}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => generateRecommendations()}
            disabled={recommendationsLoading}
            className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-sm font-medium text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Loading Skeletons */}
      {recommendationsLoading && (
        <section aria-label="Loading recommendations" className="space-y-4">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-800 bg-[#111B2E] p-6 space-y-4 animate-pulse"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-2">
                  <div className="h-3 w-40 bg-slate-800 rounded" />
                  <div className="h-6 w-64 bg-slate-800 rounded" />
                </div>
                <div className="h-8 w-24 bg-slate-800 rounded" />
              </div>
              <div className="h-4 w-full max-w-2xl bg-slate-800/80 rounded" />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="h-24 bg-slate-800/60 rounded-lg" />
                <div className="h-24 bg-slate-800/60 rounded-lg" />
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Empty State if user has not generated yet or error occurred with 0 cached */}
      {!recommendationsLoading && recommendations.length === 0 && !recommendationsError && (
        <section className="rounded-xl border border-slate-800 bg-[#111B2E] p-8 text-center space-y-4">
          <Sparkles className="w-6 h-6 text-[#8B5CF6] mx-auto" />
          <h2 className="text-lg font-semibold text-white">
            Ready to Generate Your Career Matches
          </h2>
          <p className="text-sm text-slate-400 max-w-lg mx-auto">
            Run Gemini analysis over your profile to get 4–5 ranked career directions with
            personalized explanations, honest watch-outs, and first-year starting steps.
          </p>
          <button
            type="button"
            onClick={() => generateRecommendations()}
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#3B82F6] hover:bg-blue-500 text-sm font-medium text-white cursor-pointer"
          >
            <span>Generate Career Recommendations</span>
          </button>
        </section>
      )}

      {/* Recommendations List */}
      {!recommendationsLoading && recommendations.length > 0 && (
        <section aria-label="Personalized career recommendations" className="space-y-5">
          {recommendations.map((rec, index) => {
            const track = getCareerTrackById(rec.careerId);
            if (!track) return null;

            const isPinned = profile.careerState.targetCareerId === rec.careerId;

            return (
              <article
                key={rec.careerId}
                className={`rounded-xl border p-6 sm:p-7 space-y-5 transition-colors ${
                  isPinned
                    ? "border-[#3B82F6] bg-[#111B2E]"
                    : "border-slate-800 bg-[#111B2E]"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-800/80 pb-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span className="font-mono tabular-nums text-[#8B5CF6] font-medium">
                        Match 0{index + 1}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{CAREER_DOMAIN_LABELS[track.domain]}</span>
                      <span aria-hidden="true">·</span>
                      <span>Learning curve: {track.learningCurve}</span>
                      <span aria-hidden="true">·</span>
                      <span>Internships: {track.internshipAccessibility}</span>
                    </div>
                    <h2 className="text-xl font-bold text-white">{track.title}</h2>
                    <p className="text-sm text-slate-300 leading-relaxed">{rec.fitSummary}</p>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3 shrink-0">
                    <div className="text-right">
                      <div className="text-2xl font-bold font-mono tabular-nums text-white">
                        {rec.matchScore}
                        <span className="text-sm font-normal text-slate-400">/100</span>
                      </div>
                      <div className="text-[11px] text-slate-400">Exploratory Fit</div>
                    </div>

                    <button
                      type="button"
                      onClick={() => pinTargetCareer(rec.careerId)}
                      aria-pressed={isPinned}
                      className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-[#3B82F6] ${
                        isPinned
                          ? "bg-[#3B82F6] text-white"
                          : "border border-slate-700 bg-[#080E1A] hover:bg-[#17233B] text-slate-200"
                      }`}
                    >
                      {isPinned ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Pinned Target</span>
                        </>
                      ) : (
                        <>
                          <Pin className="w-3.5 h-3.5 text-[#3B82F6]" />
                          <span>Pin as Target Career</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {rec.scoreLimitationNote && (
                  <p className="text-xs text-slate-400 leading-relaxed">
                    <span className="text-slate-300 font-medium">Score context:</span>{" "}
                    {rec.scoreLimitationNote}
                  </p>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-4 space-y-2">
                    <h3 className="text-xs font-semibold text-emerald-400">
                      Why This Fits Your Profile
                    </h3>
                    <ul className="space-y-1.5 text-sm text-slate-300">
                      {rec.whyItFits.map((reason, i) => (
                        <li key={i} className="leading-relaxed">
                          • {reason}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#080E1A] p-4 space-y-2">
                    <h3 className="text-xs font-semibold text-amber-400">
                      Challenges &amp; Watch-Outs
                    </h3>
                    <ul className="space-y-1.5 text-sm text-slate-300">
                      {rec.watchOuts.map((warn, i) => (
                        <li key={i} className="leading-relaxed">
                          • {warn}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800/90 bg-[#080E1A] px-4 py-3 text-sm">
                  <span className="font-medium text-[#3B82F6]">
                    Recommended First-Year Focus:{" "}
                  </span>
                  <span className="text-slate-200">{rec.firstYearFocus}</span>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
