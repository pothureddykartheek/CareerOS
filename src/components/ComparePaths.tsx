import { useMemo } from "react";
import { Check, Columns3, LayoutGrid, Pin, Target, Trash2 } from "lucide-react";
import { CAREER_CATALOG, CAREER_DOMAIN_LABELS, getCareerTrackById } from "../data/careerCatalog.ts";
import type { CareerTrack } from "../domain/types.ts";
import { useCareerOS } from "../context/CareerOSContext.tsx";

export function ComparePaths() {
  const {
    profile,
    setActiveView,
    toggleShortlistCareer,
    pinTargetCareer,
    openSkillGapsForCareer,
  } = useCareerOS();

  const shortlistedTracks = useMemo(
    () =>
      profile.careerState.shortlistedCareerIds
        .map((id) => getCareerTrackById(id))
        .filter((track): track is CareerTrack => Boolean(track)),
    [profile.careerState.shortlistedCareerIds]
  );

  const recommendationById = useMemo(() => {
    const map = new Map<string, number>();
    for (const rec of profile.discoveryOutputs.recommendations) {
      map.set(rec.careerId, rec.matchScore);
    }
    return map;
  }, [profile.discoveryOutputs.recommendations]);

  if (shortlistedTracks.length < 2) {
    return (
      <section className="rounded-xl border border-slate-800 bg-[#111B2E] p-8 sm:p-10 space-y-6">
        <div className="space-y-2 max-w-xl">
          <div className="flex items-center gap-2 text-xs font-medium text-[#8B5CF6]">
            <Columns3 className="w-4 h-4" />
            <span>Compare Paths · {shortlistedTracks.length}/3 Shortlisted</span>
          </div>
          <h1 className="text-2xl font-bold text-white">
            Select 2 or 3 Careers to Compare Side by Side
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Add at least two career tracks from the Explore Catalog (or quick-pick below) to
            compare coding intensity, math depth, learning curve, starter projects, and internship
            accessibility.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {CAREER_CATALOG.slice(0, 6).map((track) => {
            const added = profile.careerState.shortlistedCareerIds.includes(track.id);
            return (
              <button
                key={track.id}
                type="button"
                onClick={() => toggleShortlistCareer(track.id)}
                className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  added
                    ? "bg-[#3B82F6] text-white"
                    : "border border-slate-700 bg-[#080E1A] hover:bg-[#17233B] text-slate-200"
                }`}
              >
                {added ? `Selected: ${track.title}` : `+ ${track.title}`}
              </button>
            );
          })}
        </div>

        <div>
          <button
            type="button"
            onClick={() => setActiveView("explore")}
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#3B82F6] hover:bg-blue-500 text-sm font-medium text-white cursor-pointer"
          >
            <LayoutGrid className="w-4 h-4" />
            <span>Browse Full 12-Track Catalog</span>
          </button>
        </div>
      </section>
    );
  }

  const rows: {
    label: string;
    render: (track: CareerTrack) => string;
    mono?: boolean;
  }[] = [
    {
      label: "Domain",
      render: (t) => CAREER_DOMAIN_LABELS[t.domain],
    },
    {
      label: "AI Match Score",
      render: (t) => {
        const s = recommendationById.get(t.id);
        return typeof s === "number" ? `${s}/100` : "Not in top matches";
      },
      mono: true,
    },
    {
      label: "Coding Intensity",
      render: (t) => `${t.codingIntensity}/5`,
      mono: true,
    },
    {
      label: "Design & Product Weight",
      render: (t) => `${t.designProductWeight}/5`,
      mono: true,
    },
    {
      label: "Mathematics Depth",
      render: (t) => `${t.mathDepth}/5`,
      mono: true,
    },
    {
      label: "Learning Curve",
      render: (t) => `${t.learningCurve} (${t.beginnerFriendly ? "Beginner friendly" : "Steeper ramp"})`,
    },
    {
      label: "Internship Accessibility",
      render: (t) => t.internshipAccessibility,
    },
    {
      label: "Work Split (Build / Solve / Collab)",
      render: (t) =>
        `${t.dailyWorkBalance.building}% / ${t.dailyWorkBalance.problemSolving}% / ${t.dailyWorkBalance.collaboration}%`,
      mono: true,
    },
    {
      label: "First-Year Project Idea",
      render: (t) => t.firstYearProjects[0] ?? "Portfolio starter project",
    },
    {
      label: "Honest Trade-Off",
      render: (t) => t.honestTradeOff,
    },
  ];

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-800 bg-[#111B2E] p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="text-[#8B5CF6] font-medium">Compare Paths</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {shortlistedTracks.length} of 3 Shortlisted
            </span>
          </div>
          <h1 className="text-2xl font-bold text-white">Side-by-Side Career Matrix</h1>
        </div>

        <button
          type="button"
          onClick={() => setActiveView("explore")}
          className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-700 bg-[#080E1A] hover:bg-[#17233B] text-xs font-medium text-white whitespace-nowrap cursor-pointer"
        >
          <LayoutGrid className="w-4 h-4 text-slate-400" />
          <span>Edit Shortlist in Explore</span>
        </button>
      </section>

      {/* Desktop Side-by-Side Table */}
      <section className="hidden md:block rounded-xl border border-slate-800 bg-[#111B2E] overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-800 bg-[#0B1221]">
              <th className="p-4 text-xs font-semibold text-slate-400 w-52 align-top">
                Comparison Dimension
              </th>
              {shortlistedTracks.map((track) => {
                const isPinned = profile.careerState.targetCareerId === track.id;
                return (
                  <th key={track.id} className="p-4 align-top border-l border-slate-800/80">
                    <div className="space-y-3">
                      <div className="text-base font-bold text-white">{track.title}</div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => pinTargetCareer(track.id)}
                          className={`min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                            isPinned
                              ? "bg-[#3B82F6] text-white"
                              : "border border-slate-700 bg-[#080E1A] hover:bg-[#17233B] text-slate-200"
                          }`}
                        >
                          {isPinned ? <Check className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
                          <span>{isPinned ? "Target" : "Pin Target"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openSkillGapsForCareer(track.id)}
                          className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-700 bg-[#080E1A] hover:bg-[#17233B] text-xs font-medium text-slate-200 whitespace-nowrap cursor-pointer"
                        >
                          <Target className="w-3 h-3 text-[#8B5CF6]" />
                          <span>Skill Gaps</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleShortlistCareer(track.id)}
                          aria-label={`Remove ${track.title} from shortlist`}
                          className="min-h-[36px] inline-flex items-center justify-center px-2 py-1.5 rounded-md border border-slate-800 text-slate-400 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80 text-sm">
            {rows.map((row) => (
              <tr key={row.label} className="hover:bg-slate-800/20">
                <td className="p-4 text-xs font-medium text-slate-400 align-top">
                  {row.label}
                </td>
                {shortlistedTracks.map((track) => (
                  <td
                    key={track.id}
                    className={`p-4 border-l border-slate-800/80 align-top text-slate-200 leading-relaxed ${
                      row.mono ? "font-mono tabular-nums" : ""
                    }`}
                  >
                    {row.render(track)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Mobile Stacked Readable Comparison */}
      <section className="md:hidden space-y-4">
        {shortlistedTracks.map((track) => {
          const isPinned = profile.careerState.targetCareerId === track.id;
          return (
            <article
              key={track.id}
              className="rounded-xl border border-slate-800 bg-[#111B2E] p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
                <div>
                  <div className="text-xs text-[#8B5CF6]">
                    {CAREER_DOMAIN_LABELS[track.domain]}
                  </div>
                  <h2 className="text-lg font-bold text-white">{track.title}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => toggleShortlistCareer(track.id)}
                  aria-label={`Remove ${track.title} from shortlist`}
                  className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg border border-slate-800 text-slate-400 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <dl className="divide-y divide-slate-800/70 text-xs">
                {rows.slice(1).map((row) => (
                  <div key={row.label} className="py-2.5 flex justify-between gap-4">
                    <dt className="text-slate-400">{row.label}</dt>
                    <dd
                      className={`text-right text-slate-200 max-w-[60%] ${
                        row.mono ? "font-mono tabular-nums" : ""
                      }`}
                    >
                      {row.render(track)}
                    </dd>
                  </div>
                ))}
              </dl>

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => pinTargetCareer(track.id)}
                  className={`flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium cursor-pointer ${
                    isPinned
                      ? "bg-[#3B82F6] text-white"
                      : "border border-slate-700 bg-[#080E1A] text-white"
                  }`}
                >
                  {isPinned ? <Check className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                  <span>{isPinned ? "Pinned Target" : "Pin Target"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openSkillGapsForCareer(track.id)}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-700 bg-[#080E1A] text-xs font-medium text-white cursor-pointer"
                >
                  <Target className="w-3.5 h-3.5 text-[#8B5CF6]" />
                  <span>Skill Gaps</span>
                </button>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
