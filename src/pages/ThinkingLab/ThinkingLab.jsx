import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import Button from "../../components/Button/Button";
import { apiRequest } from "../../api";
import "./ThinkingLab.css";

const areas = [
  {
    id: "logical-thinking",
    title: "Logical Thinking",
    description: "Trace behavior, uncover conditions, and reason from evidence.",
  },
  {
    id: "creative-thinking",
    title: "Creative Thinking",
    description: "Explore multiple technical approaches and make trade-offs explicit.",
  },
  {
    id: "problem-solving",
    title: "Problem Solving",
    description: "Investigate real engineering scenarios and test hypotheses.",
  },
];

const rubricLabels = [
  ["problemUnderstanding", "Problem understanding"],
  ["logicalConsistency", "Logical consistency"],
  ["technicalCorrectness", "Technical correctness"],
  ["reasoningDepth", "Reasoning depth"],
  ["alternatives", "Alternative approaches"],
  ["practicalFeasibility", "Practical feasibility"],
  ["explanationQuality", "Explanation quality"],
  ["creativity", "Creativity"],
  ["constraintAwareness", "Awareness of constraints"],
];
const rubricLevels = [
  "Not addressed yet",
  "Partly considered",
  "Reasoned through",
  "Clearly justified",
];

function ChallengeLibrary() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [challenges, setChallenges] = useState([]);
  const [areaCounts, setAreaCounts] = useState({});
  const [domains, setDomains] = useState([]);
  const area = searchParams.get("area") || "";
  const [difficulty, setDifficulty] = useState("");
  const [domain, setDomain] = useState("");
  const [query, setQuery] = useState("");
  const [bookmarksOnly, setBookmarksOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pendingBookmark, setPendingBookmark] = useState("");

  useEffect(() => {
    let cancelled = false;
    apiRequest("/api/challenges/areas")
      .then((result) => {
        if (!cancelled) {
          setAreaCounts(Object.fromEntries(result.map((item) => [item.area, item.challengeCount])));
        }
      })
      .catch((requestError) => {
        if (!cancelled) setError(requestError.message);
      });
    apiRequest("/api/challenges?limit=100")
      .then(({ challenges: allChallenges }) => {
        if (!cancelled) {
          setDomains([...new Set(allChallenges.map((challenge) => challenge.technicalDomain))].sort());
        }
      })
      .catch((requestError) => {
        if (!cancelled) setError(requestError.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadChallenges = async () => {
      setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams({ limit: "100" });
        if (area) params.set("area", area);
        if (difficulty) params.set("difficulty", difficulty);
        if (domain) params.set("domain", domain);
        if (query.trim()) params.set("q", query.trim());
        const result = await apiRequest(`/api/challenges?${params}`);
        let visible = result.challenges;
        if (bookmarksOnly) {
          const { bookmarks } = await apiRequest("/api/bookmarks/challenges");
          const ids = new Set(bookmarks.map((bookmark) => bookmark.id));
          visible = visible.filter((challenge) => ids.has(challenge.id));
        }
        if (!cancelled) setChallenges(visible);
      } catch (requestError) {
        if (!cancelled) setError(requestError.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    loadChallenges();
    return () => {
      cancelled = true;
    };
  }, [area, difficulty, domain, query, bookmarksOnly]);

  const toggleBookmark = async (challenge) => {
    setPendingBookmark(challenge.id);
    setError("");
    try {
      await apiRequest(`/api/bookmarks/challenges/${challenge.id}`, {
        method: "PUT",
        body: JSON.stringify({ bookmarked: !challenge.isBookmarked }),
      });
      setChallenges((current) => current.map((item) =>
        item.id === challenge.id
          ? { ...item, isBookmarked: !item.isBookmarked }
          : item,
      ));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setPendingBookmark("");
    }
  };

  const toggleArea = (selectedArea) => {
    const nextArea = area === selectedArea ? "" : selectedArea;
    setSearchParams(nextArea ? { area: nextArea } : {});
  };

  return (
    <main className="thinking-lab">
      <div className="thinking-lab__shell">
        <header className="thinking-lab__header">
          <div>
            <p className="thinking-lab__eyebrow">LOGIX · THINK CLEARLY. BUILD BETTER.</p>
            <h1>Logix Lab</h1>
            <p>Work through technical challenges, explain your reasoning, and learn from the trade-offs.</p>
          </div>
          <div className="thinking-lab__header-links">
            <Link className="thinking-lab__progress-link" to="/interviews">Mock interviews <span aria-hidden="true">→</span></Link>
            <Link className="thinking-lab__progress-link" to="/dashboard">View progress <span aria-hidden="true">→</span></Link>
          </div>
        </header>

        <section className="thinking-lab__areas" aria-label="Learning areas">
          {areas.map((item) => (
            <button
              type="button"
              key={item.id}
              className={`thinking-area${area === item.id ? " is-active" : ""}`}
              onClick={() => toggleArea(item.id)}
              aria-pressed={area === item.id}
            >
              <span>{String(areaCounts[item.id] || 0).padStart(2, "0")} challenges</span>
              <strong>{item.title}</strong>
              <small>{item.description}</small>
            </button>
          ))}
        </section>

        <section className="thinking-lab__catalog" aria-label="Browse technical challenges">
          <div className="challenge-filters">
            <label className="challenge-filter challenge-filter--search">
              <span>Search</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search problems, domains, or skills"
              />
            </label>
            <label className="challenge-filter">
              <span>Difficulty</span>
              <select value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
                <option value="">All levels</option>
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
                <option value="expert">Expert</option>
              </select>
            </label>
            <label className="challenge-filter">
              <span>Technical domain</span>
              <select value={domain} onChange={(event) => setDomain(event.target.value)}>
                <option value="">All domains</option>
                {domains.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <button
              type="button"
              className={`challenge-filter__bookmark${bookmarksOnly ? " is-active" : ""}`}
              onClick={() => setBookmarksOnly((current) => !current)}
              aria-pressed={bookmarksOnly}
            >
              {bookmarksOnly ? "Showing saved" : "Saved challenges"}
            </button>
          </div>

          {error && <p className="thinking-lab__error" role="alert">{error}</p>}
          <div className="challenge-list-heading">
            <h2>{area ? areas.find((item) => item.id === area)?.title : "Technical challenges"}</h2>
            <span>{loading ? "Loading..." : `${challenges.length} shown`}</span>
          </div>

          {loading ? (
            <p className="thinking-lab__status" role="status">Loading challenges...</p>
          ) : challenges.length ? (
            <div className="challenge-grid">
              {challenges.map((challenge) => (
                <article className="challenge-tile" key={challenge.id}>
                  <div className="challenge-tile__meta">
                    <span>{challenge.area.replaceAll("-", " ")}</span>
                    <span>{challenge.difficulty}</span>
                  </div>
                  <h3><Link to={`/thinking-lab/${challenge.slug}`}>{challenge.title}</Link></h3>
                  <p>{challenge.description}</p>
                  <div className="challenge-tile__details">
                    <span>{challenge.technicalDomain}</span>
                    <span>{challenge.challengeType.replaceAll("-", " ")}</span>
                    <span>{challenge.hintCount} progressive hints</span>
                  </div>
                  <div className="challenge-tile__actions">
                    <Link to={`/thinking-lab/${challenge.slug}`}>Open challenge <span aria-hidden="true">→</span></Link>
                    <button
                      type="button"
                      onClick={() => toggleBookmark(challenge)}
                      disabled={pendingBookmark === challenge.id}
                      aria-pressed={challenge.isBookmarked}
                      aria-label={`${challenge.isBookmarked ? "Remove saved challenge" : "Save challenge"}: ${challenge.title}`}
                    >
                      {challenge.isBookmarked ? "Saved" : "Save"}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="thinking-lab__empty">
              <h3>{bookmarksOnly ? "No saved challenges yet" : "No matching challenges"}</h3>
              <p>{bookmarksOnly ? "Save a challenge to find it here later." : "Try clearing a filter or changing your search."}</p>
              {(area || difficulty || domain || query) && (
                <Button variant="secondary" onClick={() => {
                  setSearchParams({});
                  setDifficulty("");
                  setDomain("");
                  setQuery("");
                  setBookmarksOnly(false);
                }}>Clear filters</Button>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function ChallengeWorkspace({ slug }) {
  const [challenge, setChallenge] = useState(null);
  const [attempt, setAttempt] = useState(null);
  const [reasoning, setReasoning] = useState("");
  const [solution, setSolution] = useState("");
  const [alternatives, setAlternatives] = useState("");
  const [selectedOption, setSelectedOption] = useState("");
  const [revealedHints, setRevealedHints] = useState([]);
  const [assessment, setAssessment] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const loadAttempt = async () => {
      setLoading(true);
      setError("");
      try {
        const result = await apiRequest(`/api/challenges/${encodeURIComponent(slug)}/attempts`, {
          method: "POST",
          body: JSON.stringify({ retry: retry > 0 }),
        });
        if (cancelled) return;
        const saved = result.attempt;
        setChallenge(saved.challenge?.explanation ? saved.challenge : result.challenge);
        setAttempt(saved);
        setReasoning(saved.reasoning || "");
        setSolution(saved.solution || "");
        setAlternatives(saved.alternatives || "");
        setSelectedOption(saved.selectedOption || "");
        setAssessment(saved.selfAssessment || {});
        setRevealedHints(saved.hints || []);
      } catch (requestError) {
        if (!cancelled) setError(requestError.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    loadAttempt();
    return () => {
      cancelled = true;
    };
  }, [slug, retry]);

  useEffect(() => {
    if (!attempt || attempt.status !== "active" || loading) return undefined;
    const timer = setTimeout(async () => {
      setSaving(true);
      try {
        await apiRequest(`/api/challenge-attempts/${attempt.id}`, {
          method: "PUT",
          body: JSON.stringify({ reasoning, solution, alternatives, selectedOption }),
        });
      } catch (requestError) {
        setError(requestError.message);
      } finally {
        setSaving(false);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [attempt, reasoning, solution, alternatives, selectedOption, loading]);

  const submit = async () => {
    if (!attempt) return;
    setSubmitting(true);
    setError("");
    try {
      const result = await apiRequest(`/api/challenge-attempts/${attempt.id}/submit`, {
        method: "POST",
        body: JSON.stringify({ reasoning, solution, alternatives, selectedOption }),
      });
      setAttempt(result);
      if (result.challenge) setChallenge(result.challenge);
      setAssessment(result.selfAssessment || {});
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  };

  const revealHint = async () => {
    if (!attempt || !challenge) return;
    const hintNumber = revealedHints.length + 1;
    setError("");
    try {
      const result = await apiRequest(`/api/challenge-attempts/${attempt.id}/hints/${hintNumber}`, {
        method: "POST",
      });
      setRevealedHints((current) => [...current, result]);
      setAttempt((current) => ({ ...current, hintsRevealed: hintNumber }));
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const saveAssessment = async () => {
    setError("");
    try {
      await apiRequest(`/api/challenge-attempts/${attempt.id}/assessment`, {
        method: "PUT",
        body: JSON.stringify({ assessment }),
      });
      setAttempt((current) => ({ ...current, selfAssessment: assessment }));
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  if (loading) {
    return <main className="thinking-lab"><p className="thinking-lab__status" role="status">Restoring your challenge...</p></main>;
  }
  if (error && !challenge) {
    return <main className="thinking-lab"><section className="thinking-lab__empty" role="alert"><h1>Challenge unavailable</h1><p>{error}</p><Link to="/thinking-lab">Back to challenges</Link></section></main>;
  }
  if (!challenge || !attempt) return null;

  const submitted = attempt.status === "submitted";
  const isMultipleChoice = challenge.evaluationMode === "multiple-choice";
  const hasCompleteAssessment = rubricLabels.every(([key]) => Number.isSafeInteger(assessment[key]));

  return (
    <main className="thinking-lab">
      <div className="thinking-lab__shell thinking-workspace">
        <Link className="thinking-workspace__back" to="/thinking-lab">← All challenges</Link>
        {error && <p className="thinking-lab__error" role="alert">{error}</p>}
        <header className="thinking-workspace__header">
          <p className="thinking-lab__eyebrow">{challenge.area.replaceAll("-", " ")} · {challenge.technicalDomain}</p>
          <h1>{challenge.title}</h1>
          <p>{challenge.description}</p>
          <div className="challenge-tile__details">
            <span>{challenge.subcategory}</span>
            <span>{challenge.difficulty}</span>
            <span>{challenge.challengeType.replaceAll("-", " ")}</span>
            {challenge.source?.classification === "verified-report" && challenge.source.company && (
              <span>Verified report: {challenge.source.company}</span>
            )}
          </div>
          {challenge.source?.classification === "research-inspired" && (
            <p className="thinking-workspace__source">
              Original LOGIX content, research-inspired; not a company-reported interview question.
              {challenge.source.url && (
                <> <a href={challenge.source.url} target="_blank" rel="noreferrer">View the official source</a>.</>
              )}
            </p>
          )}
          {challenge.source?.classification === "verified-report" && challenge.source.url && (
            <p className="thinking-workspace__source">
              <a href={challenge.source.url} target="_blank" rel="noreferrer">
                View the verified source for {challenge.source.company}
              </a>
            </p>
          )}
        </header>

        <section className="thinking-workspace__problem">
          <div>
            <p className="thinking-lab__eyebrow">THE CHALLENGE</p>
            <pre>{challenge.problemStatement}</pre>
          </div>
          {challenge.constraints.length > 0 && (
            <aside>
              <h2>Constraints</h2>
              <ul>{challenge.constraints.map((item) => <li key={item}>{item}</li>)}</ul>
            </aside>
          )}
          {challenge.inputOutputSpec && (
            <p className="thinking-workspace__spec"><strong>Expected format:</strong> {challenge.inputOutputSpec}</p>
          )}
        </section>

        {submitted && revealedHints.length > 0 && (
          <section className="thinking-hints" aria-label="Previously revealed hints">
            <div className="thinking-section-heading">
              <div><p className="thinking-lab__eyebrow">YOUR WORK</p><h2>Hints you used</h2></div>
            </div>
            <ol>{revealedHints.map((hint) => <li key={hint.hint_order}>{hint.hint}</li>)}</ol>
          </section>
        )}

        {!submitted && (
          <section className="thinking-hints" aria-label="Progressive hints">
            <div className="thinking-section-heading">
              <div><p className="thinking-lab__eyebrow">NEED A NUDGE?</p><h2>Progressive hints</h2></div>
              <span>{revealedHints.length} / {challenge.hintCount} revealed</span>
            </div>
            {revealedHints.length > 0 && (
              <ol>{revealedHints.map((hint) => <li key={hint.hint_order}>{hint.hint}</li>)}</ol>
            )}
            {revealedHints.length < challenge.hintCount && (
              <Button variant="secondary" onClick={revealHint}>Reveal next hint</Button>
            )}
          </section>
        )}

        {!submitted ? (
          <section className="thinking-response">
            <div className="thinking-section-heading">
              <div><p className="thinking-lab__eyebrow">YOUR WORKSPACE</p><h2>Think it through</h2></div>
              <span>{saving ? "Saving..." : "Draft saves as you work"}</span>
            </div>
            {isMultipleChoice && (
              <fieldset className="thinking-options">
                <legend>Choose an answer</legend>
                {challenge.options.map((option) => (
                  <label key={option.id} className={selectedOption === option.text ? "is-selected" : ""}>
                    <input
                      type="radio"
                      name="challenge-option"
                      value={option.text}
                      checked={selectedOption === option.text}
                      onChange={() => setSelectedOption(option.text)}
                    />
                    <span>{option.text}</span>
                  </label>
                ))}
              </fieldset>
            )}
            <label className="thinking-response__field">
              <span>{isMultipleChoice ? "Why do you think this is the answer?" : "What information do you still need? What are your hypotheses and first tests?"}</span>
              <textarea value={reasoning} onChange={(event) => setReasoning(event.target.value)} rows="4" maxLength="12000" disabled={submitted} />
            </label>
            <label className="thinking-response__field">
              <span>{isMultipleChoice ? "Explain your answer (optional)" : "Propose a solution or investigation plan"}</span>
              <textarea value={solution} onChange={(event) => setSolution(event.target.value)} rows="5" maxLength="12000" disabled={submitted} />
            </label>
            {!isMultipleChoice && (
              <label className="thinking-response__field">
                <span>Other approaches and their trade-offs (optional)</span>
                <textarea value={alternatives} onChange={(event) => setAlternatives(event.target.value)} rows="3" maxLength="12000" disabled={submitted} />
              </label>
            )}
            <div className="thinking-response__actions">
              <span>{isMultipleChoice
                ? "The selected answer will be checked when you submit."
                : "Open-ended work is reviewed with a transparent self-assessment rubric, not exact-text matching."}</span>
              <Button onClick={submit} disabled={submitting || (isMultipleChoice ? !selectedOption : !solution.trim())}>
                {submitting ? "Submitting..." : "Submit reasoning"}
              </Button>
            </div>
          </section>
        ) : (
          <section className="thinking-reference">
            <div className={`thinking-reference__result${attempt.isCorrect === true ? " is-correct" : attempt.isCorrect === false ? " is-incorrect" : ""}`}>
              {isMultipleChoice
                ? attempt.isCorrect ? "Correct. Review why the reasoning works." : "Not quite. Review the answer and reasoning."
                : "Submission recorded. Your response was not automatically scored."}
            </div>
            {isMultipleChoice && (
              <p><strong>Expected answer:</strong> {challenge.expectedAnswer}</p>
            )}
            <p className="thinking-lab__eyebrow">REFERENCE EXPLANATION</p>
            <p>{challenge.explanation}</p>
            <h2>Reasoning, step by step</h2>
            <ol>{challenge.reasoningSteps.map((step) => <li key={step}>{step}</li>)}</ol>
            {challenge.alternatives.length > 0 && (
              <>
                <h2>Alternative approaches</h2>
                <div className="thinking-alternatives">
                  {challenge.alternatives.map((alternative) => (
                    <article key={alternative.title}>
                      <h3>{alternative.title}</h3>
                      <p>{alternative.description}</p>
                      <p><strong>Trade-off:</strong> {alternative.tradeoffs}</p>
                    </article>
                  ))}
                </div>
              </>
            )}
            {challenge.commonMistakes.length > 0 && (
              <>
                <h2>Common mistakes</h2>
                <ul>{challenge.commonMistakes.map((mistake) => <li key={mistake}>{mistake}</li>)}</ul>
              </>
            )}
            {(challenge.timeComplexity || challenge.spaceComplexity) && (
              <p className="thinking-reference__complexity">
                <strong>Complexity:</strong> Time {challenge.timeComplexity} · Space {challenge.spaceComplexity}
              </p>
            )}
            {challenge.evaluationMode === "guided-rubric" && (
              <section className="thinking-assessment">
                <p className="thinking-lab__eyebrow">YOUR REVIEW, NOT AN AUTOMATED SCORE</p>
                <h2>Self-assess your reasoning</h2>
                <p>Compare your response with the reference. Choose the description that best fits your work.</p>
                {rubricLabels.map(([key, label]) => (
                  <label key={key}>
                    <span>{label}</span>
                    <select
                      value={assessment[key] ?? ""}
                      onChange={(event) => setAssessment((current) => ({
                        ...current,
                        [key]: Number(event.target.value),
                      }))}
                    >
                      <option value="">Choose a level</option>
                      {rubricLevels.map((level, index) => <option value={index} key={level}>{level}</option>)}
                    </select>
                  </label>
                ))}
                <Button variant="secondary" onClick={saveAssessment} disabled={!hasCompleteAssessment}>
                  {attempt.selfAssessment ? "Update self-assessment" : "Save self-assessment"}
                </Button>
                {attempt.selfAssessment && <p role="status">Your self-assessment is saved.</p>}
              </section>
            )}
            <Button variant="secondary" onClick={() => setRetry((current) => current + 1)}>Try this challenge again</Button>
          </section>
        )}
      </div>
    </main>
  );
}

function ThinkingLab() {
  const { slug } = useParams();
  const mode = useMemo(() => slug || "", [slug]);
  return mode ? <ChallengeWorkspace slug={mode} /> : <ChallengeLibrary />;
}

export default ThinkingLab;
