import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiRequest } from "../../api";
import Button from "../../components/Button/Button";
import "./Interviews.css";

const areas = {
  "logical-thinking": "Logical Thinking",
  "creative-thinking": "Creative Thinking",
  "problem-solving": "Problem Solving",
};

const rubric = [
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

function InterviewAssessment({ interviewId, item, onUpdated }) {
  const [assessment, setAssessment] = useState(item.selfAssessment || {});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const complete = rubric.every(([criterion]) =>
    Number.isSafeInteger(assessment[criterion]) &&
    assessment[criterion] >= 0 &&
    assessment[criterion] <= 3);

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await apiRequest(
        `/api/interviews/${interviewId}/items/${item.id}/assessment`,
        {
          method: "PUT",
          body: JSON.stringify({ assessment }),
        },
      );
      onUpdated(response);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="interview-assessment" onSubmit={submit}>
      <h4>Self-assess your response</h4>
      <p>These ratings are for reflection only; LOGIX does not automatically score open-ended reasoning.</p>
      {rubric.map(([criterion, label]) => (
        <label key={criterion}>
          <span>{label}</span>
          <select
            required
            value={assessment[criterion] ?? ""}
            onChange={(event) => setAssessment((current) => ({
              ...current,
              [criterion]: Number(event.target.value),
            }))}
          >
            <option value="" disabled>Select a rating</option>
            <option value="0">0 · Not addressed yet</option>
            <option value="1">1 · Partly considered</option>
            <option value="2">2 · Reasoned through</option>
            <option value="3">3 · Clearly justified</option>
          </select>
        </label>
      ))}
      {error && <p className="interview-error" role="alert">{error}</p>}
      <Button type="submit" disabled={!complete || saving}>
        {saving ? "Saving..." : "Save self-assessment"}
      </Button>
    </form>
  );
}

function Interviews() {
  const { interviewId } = useParams();
  const navigate = useNavigate();
  const [history, setHistory] = useState([]);
  const [interview, setInterview] = useState(null);
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [draft, setDraft] = useState({});
  const [draftQuestionId, setDraftQuestionId] = useState("");
  const [draftStatus, setDraftStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(0);

  const acceptInterview = useCallback((result) => {
    setInterview(result);
    setNow(Date.now());
    if (result.currentQuestion) {
      setDraft({
        reasoning: result.currentQuestion.reasoning || "",
        solution: result.currentQuestion.solution || "",
        alternatives: result.currentQuestion.alternatives || "",
        selectedOption: result.currentQuestion.selectedOption || "",
        followUpResponse: result.currentQuestion.followUpResponse || "",
      });
      setDraftQuestionId(result.currentQuestion.id);
      setDraftStatus("Saved");
    } else {
      setDraftQuestionId("");
    }
  }, []);

  const loadInterview = useCallback(async (id) => {
    const result = await apiRequest(`/api/interviews/${id}`);
    acceptInterview(result);
  }, [acceptInterview]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        if (interviewId) {
          const result = await apiRequest(`/api/interviews/${interviewId}`);
          if (!cancelled) acceptInterview(result);
        } else {
          const result = await apiRequest("/api/interviews");
          if (!cancelled) {
            setHistory(result.interviews);
            setInterview(null);
          }
        }
      } catch (requestError) {
        if (!cancelled) setError(requestError.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [acceptInterview, interviewId]);

  const currentInterview = interview?.id === interviewId ? interview : null;
  const currentQuestion = currentInterview?.currentQuestion;
  const secondsLeft = useMemo(() => {
    if (!currentInterview || currentInterview.status !== "active") return 0;
    return Math.max(0, Math.ceil((new Date(currentInterview.deadlineAt).getTime() - now) / 1000));
  }, [currentInterview, now]);

  useEffect(() => {
    if (currentInterview?.status !== "active") return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    const refresh = setTimeout(() => {
      loadInterview(currentInterview.id).catch((requestError) => setError(requestError.message));
    }, Math.max(0, new Date(currentInterview.deadlineAt).getTime() - Date.now()));
    return () => {
      clearInterval(timer);
      clearTimeout(refresh);
    };
  }, [currentInterview, loadInterview]);

  useEffect(() => {
    if (
      currentInterview?.status !== "active" ||
      submitting ||
      !currentQuestion ||
      draftQuestionId !== currentQuestion.id
    ) return undefined;
    const timer = setTimeout(async () => {
      setDraftStatus("Saving...");
      try {
        await apiRequest(
          `/api/interviews/${currentInterview.id}/items/${currentQuestion.id}`,
          { method: "PUT", body: JSON.stringify(draft) },
        );
        setDraftStatus("Saved");
      } catch (requestError) {
        setDraftStatus("");
        setError(requestError.message);
      }
    }, 650);
    return () => clearTimeout(timer);
  }, [draft, draftQuestionId, currentQuestion, currentInterview, submitting]);

  async function startInterview(event) {
    event.preventDefault();
    setStarting(true);
    setError("");
    try {
      const result = await apiRequest("/api/interviews", {
        method: "POST",
        body: JSON.stringify({ durationMinutes }),
      });
      navigate(`/interviews/${result.id}`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setStarting(false);
    }
  }

  async function submitCurrent(event) {
    event.preventDefault();
    if (!currentQuestion) return;
    setSubmitting(true);
    setError("");
    try {
      const result = await apiRequest(
        `/api/interviews/${currentInterview.id}/items/${currentQuestion.id}/submit`,
        { method: "POST", body: JSON.stringify(draft) },
      );
      acceptInterview(result);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function finishInterview() {
    setSubmitting(true);
    setError("");
    try {
      if (currentQuestion) {
        await apiRequest(
          `/api/interviews/${currentInterview.id}/items/${currentQuestion.id}`,
          { method: "PUT", body: JSON.stringify(draft) },
        );
      }
      const result = await apiRequest(`/api/interviews/${currentInterview.id}/finish`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      acceptInterview(result);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  function updateDraft(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
    setDraftStatus("Unsaved changes");
  }

  if (loading) {
    return <main className="interviews-page"><p role="status">Loading mock interviews...</p></main>;
  }

  return (
    <main className="interviews-page">
      <div className="interviews-shell">
        <header className="interviews-header">
          <div>
            <p className="interviews-eyebrow">LOGIX · PRACTICE UNDER PRESSURE</p>
            <h1>Mock interviews</h1>
            <p>Practice a timed sequence of original technical challenges, follow-up questions, and changing constraints.</p>
          </div>
          <Link to="/thinking-lab">Back to Logix Lab</Link>
        </header>

        {error && <p className="interview-error" role="alert">{error}</p>}

        {!interviewId && (
          <>
            <section className="interview-start">
              <div>
                <h2>Start a timed practice session</h2>
                <p>Three ordered questions across the learning areas. Your answers are saved to this browser session.</p>
              </div>
              <form onSubmit={startInterview}>
                <label>
                  Interview duration
                  <select
                    value={durationMinutes}
                    onChange={(event) => setDurationMinutes(Number(event.target.value))}
                  >
                    <option value="15">15 minutes</option>
                    <option value="30">30 minutes</option>
                    <option value="45">45 minutes</option>
                  </select>
                </label>
                <Button type="submit" disabled={starting}>
                  {starting ? "Starting..." : "Start interview"}
                </Button>
              </form>
            </section>

            <section className="interview-history">
              <h2>Previous sessions</h2>
              {history.length ? (
                <ul>
                  {history.map((item) => (
                    <li key={item.id}>
                      <div>
                        <strong>{item.durationSeconds / 60} minute session</strong>
                        <span>{item.status} · {item.completedCount} of {item.questionCount} questions answered</span>
                      </div>
                      <Link to={`/interviews/${item.id}`}>Open session</Link>
                    </li>
                  ))}
                </ul>
              ) : <p>No interview sessions yet. Your first session will appear here.</p>}
            </section>
          </>
        )}

        {currentInterview && currentInterview.status === "active" && currentQuestion && (
          <section className="interview-session">
            <div className="interview-session__top">
              <div>
                <p className="interviews-eyebrow">QUESTION {currentQuestion.position} OF {currentInterview.questionCount}</p>
                <h2>{currentQuestion.challenge.title}</h2>
                <p>{areas[currentQuestion.challenge.area]} · {currentQuestion.challenge.difficulty} · {currentQuestion.challenge.technicalDomain}</p>
              </div>
              <div className={`interview-timer${secondsLeft < 60 ? " is-urgent" : ""}`} aria-live="polite">
                {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}
              </div>
            </div>
            <p className="interview-prompt">{currentQuestion.challenge.problemStatement}</p>
            {currentQuestion.challenge.constraints?.length > 0 && (
              <ul className="interview-constraints">
                {currentQuestion.challenge.constraints.map((constraint) => <li key={constraint}>{constraint}</li>)}
              </ul>
            )}
            <div className="interview-followup">
              <h3>Follow-up question</h3>
              <p>{currentQuestion.followUpQuestion}</p>
              <h3>New constraint</h3>
              <p>{currentQuestion.unexpectedConstraint}</p>
            </div>
            {currentQuestion.challenge.source?.classification === "research-inspired" && (
              <p className="interview-source">
                Original LOGIX challenge, research-inspired; not company-reported.
                {currentQuestion.challenge.source.url && (
                  <> Source: <a href={currentQuestion.challenge.source.url} target="_blank" rel="noreferrer">official hiring guidance</a>.</>
                )}
              </p>
            )}
            {currentQuestion.challenge.source?.classification === "verified-report" &&
              currentQuestion.challenge.source.url && (
                <p className="interview-source">
                  Verified report: {currentQuestion.challenge.source.company}.{" "}
                  <a href={currentQuestion.challenge.source.url} target="_blank" rel="noreferrer">View source</a>.
                </p>
              )}
            <form className="interview-answer" onSubmit={submitCurrent}>
              <label>
                Your reasoning
                <textarea
                  value={draft.reasoning || ""}
                  onChange={(event) => updateDraft("reasoning", event.target.value)}
                  rows="3"
                  maxLength="12000"
                  placeholder="Explain how you would investigate the problem."
                />
              </label>
              {currentQuestion.challenge.evaluationMode === "multiple-choice" ? (
                <fieldset className="interview-options">
                  <legend>Choose an answer</legend>
                  {currentQuestion.challenge.options.map((option) => (
                    <label key={option.id}>
                      <input
                        type="radio"
                        name="interview-answer"
                        value={option.text}
                        checked={draft.selectedOption === option.text}
                        onChange={() => updateDraft("selectedOption", option.text)}
                      />
                      <span>{option.text}</span>
                    </label>
                  ))}
                </fieldset>
              ) : (
                <label>
                  Proposed solution
                  <textarea
                    required
                    value={draft.solution || ""}
                    onChange={(event) => updateDraft("solution", event.target.value)}
                    rows="4"
                    maxLength="12000"
                    placeholder="Describe your approach and why it fits the constraints."
                  />
                </label>
              )}
              <label>
                Alternatives and trade-offs
                <textarea
                  value={draft.alternatives || ""}
                  onChange={(event) => updateDraft("alternatives", event.target.value)}
                  rows="2"
                  maxLength="12000"
                  placeholder="What other approach could work, and what would it cost?"
                />
              </label>
              <label>
                Response to the follow-up
                <textarea
                  required
                  value={draft.followUpResponse || ""}
                  onChange={(event) => updateDraft("followUpResponse", event.target.value)}
                  rows="3"
                  maxLength="12000"
                  placeholder="Explain how your answer changes under the new constraint."
                />
              </label>
              <div className="interview-answer__actions">
                <span role="status">{draftStatus}</span>
                <Button type="button" variant="secondary" onClick={finishInterview} disabled={submitting}>
                  End interview
                </Button>
                <Button type="submit" disabled={submitting}>Submit and continue</Button>
              </div>
            </form>
          </section>
        )}

        {currentInterview && currentInterview.status === "active" && !currentQuestion && (
          <p role="status">Loading the next question...</p>
        )}

        {currentInterview?.report && (
          <section className="interview-report">
            <div className="interview-report__heading">
              <div>
                <p className="interviews-eyebrow">SESSION {currentInterview.status.toUpperCase()}</p>
                <h2>Interview report</h2>
                <p>{currentInterview.completedCount} of {currentInterview.questionCount} questions answered · {currentInterview.durationMinutes} minute session</p>
              </div>
              <Link to="/interviews">All sessions</Link>
            </div>
            <div className="interview-report__metrics">
              <article>
                <span>Objective questions</span>
                <strong>{currentInterview.report.objective.scored
                  ? `${currentInterview.report.objective.correct} / ${currentInterview.report.objective.scored}`
                  : "Not scored"}</strong>
                <small>{currentInterview.report.objective.accuracy === null
                  ? "No submitted objective questions"
                  : `${currentInterview.report.objective.accuracy}% accuracy`}</small>
              </article>
              <article>
                <span>Open-ended self-rating</span>
                <strong>{currentInterview.report.openEnded.averageSelfRating === null
                  ? "Not rated"
                  : `${currentInterview.report.openEnded.averageSelfRating} / 3`}</strong>
                <small>{currentInterview.report.openEnded.scoring}</small>
              </article>
            </div>
            <ol className="interview-report__items">
              {currentInterview.report.items.map((item) => (
                <li key={item.id}>
                  <article>
                    <p className="interviews-eyebrow">QUESTION {item.position}{item.submitted ? "" : " · NOT ANSWERED"}</p>
                    <h3>{item.challenge.title}</h3>
                    <p>{item.challenge.problemStatement}</p>
                    {item.submitted && item.challenge.evaluationMode === "multiple-choice" && (
                      <p className={item.isCorrect ? "interview-correct" : "interview-incorrect"}>
                        Your answer: {item.selectedOption || "No answer"} · {item.isCorrect ? "Correct" : "Review"}
                      </p>
                    )}
                    {item.submitted && item.challenge.expectedAnswer && (
                      <p><strong>Reference answer:</strong> {item.challenge.expectedAnswer}</p>
                    )}
                    {item.submitted && item.challenge.explanation && (
                      <p><strong>Explanation:</strong> {item.challenge.explanation}</p>
                    )}
                    {item.submitted && item.followUpResponse && (
                      <p><strong>Your follow-up:</strong> {item.followUpResponse}</p>
                    )}
                    {item.submitted &&
                      item.challenge.evaluationMode === "guided-rubric" &&
                      !item.selfAssessment && (
                        <InterviewAssessment
                          interviewId={currentInterview.id}
                          item={item}
                          onUpdated={acceptInterview}
                        />
                      )}
                  </article>
                </li>
              ))}
            </ol>
          </section>
        )}

        {currentInterview?.status === "expired" && (
          <p className="interview-expiry-note">The timer ended. The report shows saved answers only; any unfinished response was not submitted.</p>
        )}
      </div>
    </main>
  );
}

export default Interviews;
