import { useState, useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { getProfileInsight } from "@/lib/engine/personality-insights";
import { personalityScoreShares, type AssessmentResult } from "@/lib/engine/assessment";

interface PersonalityProfile {
  characteristics: string[];
  workImplications: string[];
  description: string;
}

interface DetailsModalState {
  trait: string | null;
  characteristics: string[];
  workImplications: string[];
  score: number | null;
}

const traitColors: Record<string, string> = {
  Neuroticism: "#a84d63",
  Extraversion: "#c17531",
  "Openness to Experience": "#6a64a2",
  Agreeableness: "#397d79",
  Conscientiousness: "#567c39",
};
const fallbackColors = ["#a84d63", "#c17531", "#6a64a2", "#397d79", "#567c39"];

export function PersonalityInsightDisplay({ result }: { result: AssessmentResult }) {
  const [detailsModal, setDetailsModal] = useState<DetailsModalState>({ trait: null, characteristics: [], workImplications: [], score: null });
  const [activeTrait, setActiveTrait] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [gradientId, setGradientId] = useState("");
  const compositionTitleId = useId();
  const detailsTitleId = useId();
  const previousFocus = useRef<HTMLElement | SVGElement | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const shares = personalityScoreShares(Object.fromEntries(
    Object.entries(result.domains).map(([name, domain]) => [name, domain.score])
  ));

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
    setGradientId(`gradient-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`);
  }, []);

  const openDetailsModal = (traitName: string, profile: PersonalityProfile) => {
    if (document.activeElement instanceof HTMLElement || document.activeElement instanceof SVGElement) {
      previousFocus.current = document.activeElement;
    }
    setDetailsModal({
      trait: traitName,
      characteristics: profile.characteristics,
      workImplications: profile.workImplications,
      score: result.domains[traitName].score,
    });
  };

  const openTrait = (name: string, score: number) => {
    const profile = getProfileInsight(name, score)?.profile;
    if (profile) {
      openDetailsModal(name, profile);
    } else {
      if (document.activeElement instanceof HTMLElement || document.activeElement instanceof SVGElement) {
        previousFocus.current = document.activeElement;
      }
      setDetailsModal({ trait: name, score, characteristics: [], workImplications: [] });
    }
  };

  const closeDetailsModal = () => {
    setDetailsModal({ trait: null, characteristics: [], workImplications: [], score: null });
    previousFocus.current?.focus();
  };

  return (
    <div className="personality-insights">
      <svg width="0" height="0" style={{ position: "absolute" }}>
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#67965d" />
            <stop offset="100%" stopColor="#789e67" />
          </linearGradient>
        </defs>
      </svg>

      <section className="insights-intro">
        <p>
          Your personality traits show your natural tendencies. These insights help you understand what your responses
          reveal about how you work, interact, and approach challenges.
        </p>
      </section>

      <section className="personality-composition" aria-labelledby={compositionTitleId}>
        <h2 id={compositionTitleId}>Your trait scores, together</h2>
        <p>
          Each slice is a trait&apos;s score divided by the sum of your trait scores, rounded to make 100%.
          This is a relative view of your scores, not a measurement of how much of your personality each trait makes up.
          The individual scores below are measured separately.
        </p>
        {shares ? (
          <div className="composition-layout">
            <div className="composition-chart">
              <svg viewBox="0 0 160 160" aria-label="Trait score shares" className="composition-ring">
                {shares.map((entry, index) => {
                  const start = shares.slice(0, index).reduce((sum, previous) => sum + previous.share, 0);
                  if (entry.share === 0) return null;
                  return (
                    <circle
                      key={entry.name}
                      cx="80" cy="80" r="60" pathLength="100"
                      fill="none" stroke={traitColors[entry.name] ?? fallbackColors[index % fallbackColors.length]}
                      strokeWidth="28" strokeDasharray={`${entry.share} ${100 - entry.share}`}
                      strokeDashoffset={-start} transform="rotate(-90 80 80)"
                      className="composition-segment" role="button" tabIndex={0}
                      aria-label={`${entry.name}: ${entry.percent}% of trait score total. Show details`}
                      onMouseEnter={() => setActiveTrait(entry.name)}
                      onMouseLeave={() => setActiveTrait(null)}
                      onFocus={() => setActiveTrait(entry.name)}
                      onBlur={() => setActiveTrait(null)}
                      onClick={() => openTrait(entry.name, entry.score)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          openTrait(entry.name, entry.score);
                        }
                      }}
                    >
                      <title>{entry.name}: {entry.percent}% of trait score total</title>
                    </circle>
                  );
                })}
              </svg>
              <div className="composition-center" aria-hidden="true">
                {activeTrait ? (
                  <>
                    <strong>{shares.find((entry) => entry.name === activeTrait)?.percent}%</strong>
                    <span>{activeTrait}</span>
                  </>
                ) : (
                  <><strong>100%</strong><span>score total</span></>
                )}
              </div>
            </div>
            <ul className="composition-legend">
              {shares.map((entry, index) => (
                <li key={entry.name}>
                  <button
                    type="button" onClick={() => openTrait(entry.name, entry.score)}
                    onMouseEnter={() => setActiveTrait(entry.name)} onMouseLeave={() => setActiveTrait(null)}
                    onFocus={() => setActiveTrait(entry.name)} onBlur={() => setActiveTrait(null)}
                  >
                    <span className="composition-swatch" style={{ backgroundColor: traitColors[entry.name] ?? fallbackColors[index % fallbackColors.length] }} />
                    <span>{entry.name}</span><strong>{entry.percent}%</strong>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p>There is no score total to divide into shares because all trait scores are zero or unavailable.</p>
        )}
      </section>

      <div className="traits-grid">
        {Object.entries(result.domains).map(([domainName, domainScore]) => {
          const profileData = getProfileInsight(domainName, domainScore.score);
          if (!profileData) return null;

          const { profile } = profileData;
          return (
            <article key={domainName} className="trait-card" onClick={() => openDetailsModal(domainName, profile)}>
              <div className="trait-circle">
                <svg viewBox="0 0 120 120" className="progress-ring">
                  <defs>
                    <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#67965d" />
                      <stop offset="100%" stopColor="#789e67" />
                    </linearGradient>
                  </defs>
                  <circle cx="60" cy="60" r="54" className="progress-ring-bg" />
                  <circle
                    cx="60"
                    cy="60"
                    r="54"
                    className="progress-ring-fill"
                    style={{
                      stroke: `url(#${gradientId})`,
                      strokeDasharray: `${2 * Math.PI * 54}`,
                      strokeDashoffset: `${2 * Math.PI * 54 * (1 - domainScore.score)}`,
                    }}
                  />
                </svg>
                <div className="circle-content">
                  <div className="percentage">{Math.round(domainScore.score * 100)}%</div>
                </div>
              </div>

              <div className="trait-details">
                <h4 style={{ margin: "16px 0 8px", fontSize: "16px", fontFamily: "Georgia, serif" }}>
                  {domainName}
                </h4>

                <p style={{ fontSize: "14px", lineHeight: "1.5", margin: "0 0 12px", color: "var(--muted)" }}>
                  {profile.description}
                </p>

                <button
                  onClick={() => openDetailsModal(domainName, profile)}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--ink)",
                    fontSize: "13px",
                    fontWeight: "700",
                    cursor: "pointer",
                    padding: 0,
                    textAlign: "center",
                    width: "100%",
                    textDecoration: "underline",
                  }}
                >
                  How this shows up
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {detailsModal.trait && mounted && createPortal(
        <div className="details-modal-overlay" onClick={closeDetailsModal} onKeyDown={(event) => {
          if (event.key === "Escape") closeDetailsModal();
          if (event.key === "Tab") {
            event.preventDefault();
            closeButton.current?.focus();
          }
        }}>
          <div className="details-modal" role="dialog" aria-modal="true" aria-labelledby={detailsTitleId} onClick={(e) => e.stopPropagation()}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "20px",
              }}
            >
              <h3 id={detailsTitleId} style={{ margin: 0, fontSize: "24px", fontFamily: "Georgia, serif", color: "var(--ink)" }}>
                {detailsModal.trait}
              </h3>
              <button
                onClick={closeDetailsModal}
                aria-label="Close trait details"
                autoFocus
                ref={closeButton}
                style={{
                  background: "none",
                  border: "none",
                  fontSize: "24px",
                  cursor: "pointer",
                  color: "var(--muted)",
                  padding: "0 8px",
                }}
              >
                ✕
              </button>
            </div>

            {detailsModal.characteristics.length === 0 && detailsModal.score !== null && (
              <p>
                Score: {Math.round(detailsModal.score * 100)}%. No additional description is available for this trait.
              </p>
            )}
            {detailsModal.characteristics.length > 0 && <>
            <div style={{ marginBottom: "24px" }}>
              <h4 style={{ fontSize: "14px", fontWeight: "700", color: "var(--ink)", marginBottom: "12px" }}>
                How you tend to show up
              </h4>
              <ul style={{ margin: 0, paddingLeft: "20px", fontSize: "14px", lineHeight: "1.6", color: "var(--muted)" }}>
                {detailsModal.characteristics.map((char, idx) => (
                  <li key={idx} style={{ marginBottom: "8px" }}>
                    {char}
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h4 style={{ fontSize: "14px", fontWeight: "700", color: "var(--ink)", marginBottom: "12px" }}>
                At work
              </h4>
              <ul style={{ margin: 0, paddingLeft: "20px", fontSize: "14px", lineHeight: "1.6", color: "var(--muted)" }}>
                {detailsModal.workImplications.map((impl, idx) => (
                  <li key={idx} style={{ marginBottom: "8px" }}>
                    {impl}
                  </li>
                ))}
              </ul>
            </div>
            </>}
          </div>
        </div>,
        document.body
      )}

      {Object.keys(result.facets).length > 0 && (
        <section style={{ marginTop: "32px" }}>
          <h2 style={{ fontSize: "24px", fontFamily: "Georgia, serif", marginBottom: "12px" }}>
            Deeper look: Your facets
          </h2>
          <p style={{ color: "var(--muted)", marginBottom: "20px", fontSize: "14px" }}>
            Each trait has six facets. Here&apos;s a quick view of your profile:
          </p>

          <div className="facets-grid">
            {Object.entries(result.facets).map(([facetName, facetScore]) => (
              <div key={facetName} className="facet-row">
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: "13px", fontWeight: "700", color: "var(--ink)", marginBottom: "4px" }}>
                    {facetName.split(":")[1]?.trim() || facetName}
                  </div>
                </div>
                <div style={{ width: "60px" }}>
                  <div
                    style={{
                      height: "6px",
                      background: "rgba(220, 229, 218, 0.5)",
                      borderRadius: "3px",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        height: "100%",
                        background: "linear-gradient(90deg, #67965d 0%, #789e67 100%)",
                        width: `${facetScore.score * 100}%`,
                        transition: "width 0.3s ease",
                      }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="interpretation-guide">
        <h2 style={{ fontSize: "24px", fontFamily: "Georgia, serif", marginBottom: "14px" }}>
          Keep in mind
        </h2>
        <ul style={{ listStyle: "none", padding: 0, fontSize: "14px", color: "var(--ink)" }}>
          <li style={{ marginBottom: "10px", paddingBottom: "10px", borderBottom: "1px solid var(--line)" }}>
            <strong>Tendencies, not abilities.</strong> These show how you naturally tend to work and interact, not what
            you&apos;re capable of.
          </li>
          <li style={{ marginBottom: "10px", paddingBottom: "10px", borderBottom: "1px solid var(--line)" }}>
            <strong>Context matters.</strong> You might show different traits in different situations—home versus work,
            relaxed versus stressed.
          </li>
          <li style={{ marginBottom: "10px", paddingBottom: "10px", borderBottom: "1px solid var(--line)" }}>
            <strong>No right answers.</strong> Every combination of traits has strengths. This is about understanding
            yourself better.
          </li>
          <li>
            <strong>One piece of the picture.</strong> Personality is just one part of career fit. Skills, interests,
            values, and experience matter too.
          </li>
        </ul>
      </section>
    </div>
  );
}
