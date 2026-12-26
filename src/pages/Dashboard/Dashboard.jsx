import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../../api";
import Button from "../../components/Button/Button";
import "./Dashboard.css";

const areaLabels = {
  "logical-thinking": "Logical Thinking",
  "creative-thinking": "Creative Thinking",
  "problem-solving": "Problem Solving",
};

function Dashboard() {
  const [progress, setProgress] = useState(null);
  const [recommendationData, setRecommendationData] = useState(null);
  const [areas, setAreas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const loadDashboard = async () => {
      try {
        const progressResult = await apiRequest("/api/progress");
        const [areaResult, recommendationResult] = await Promise.all([
          apiRequest("/api/challenges/areas"),
          apiRequest("/api/recommendations"),
        ]);
        if (!cancelled) {
          setProgress(progressResult);
          setAreas(areaResult);
          setRecommendationData(recommendationResult);
        }
      } catch (requestError) {
        if (!cancelled) setError(requestError.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    loadDashboard();
    return () => {
      cancelled = true;
    };
  }, [retry]);

  const totalChallenges = areas.reduce((total, area) => total + area.challengeCount, 0);

  if (loading) {
    return <main className="dashboard-page"><p role="status">Loading your progress...</p></main>;
  }

  if (error || !progress) {
    return (
      <main className="dashboard-page">
        <section className="dashboard-empty" role="alert">
          <p className="eyebrow">Progress unavailable</p>
          <h1>We couldn’t load your learning data.</h1>
          <p>{error || "Try again to restore your progress."}</p>
          <Button onClick={() => {
            setError("");
            setLoading(true);
            setRetry((current) => current + 1);
          }}>Try again</Button>
        </section>
      </main>
    );
  }

  return (
    <main className="dashboard-page">
      <section className="dashboard-header">
        <div>
          <p className="eyebrow">LOGIX · THINK. SOLVE. EXPRESS.</p>
          <h1>Your technical thinking, in progress.</h1>
          <p>Practice unfamiliar engineering problems, explain your reasoning, and revisit what you have worked through.</p>
        </div>
        <div className="dashboard-header__actions">
          <Link to="/interviews"><Button variant="secondary">Mock interview</Button></Link>
          <Link to="/thinking-lab"><Button>Open Logix Lab</Button></Link>
        </div>
      </section>

      <section className="stats-grid" aria-label="Your challenge progress">
        <article className="stat-card accent">
          <span>Completed challenges</span>
          <strong>{progress.summary.completed}</strong>
          <small>Of {totalChallenges} available</small>
        </article>
        <article className="stat-card">
          <span>Challenges attempted</span>
          <strong>{progress.summary.attempted}</strong>
          <small>Distinct challenges with saved work</small>
        </article>
        <article className="stat-card">
          <span>In progress</span>
          <strong>{progress.summary.inProgress}</strong>
          <small>Unfinished challenge attempts</small>
        </article>
        <article className="stat-card">
          <span>Recorded attempts</span>
          <strong>{progress.summary.attempts}</strong>
          <small>Across Logix Lab</small>
        </article>
        <article className="stat-card">
          <span>Objective accuracy</span>
          <strong>{progress.objective.accuracy === null ? "—" : `${progress.objective.accuracy}%`}</strong>
          <small>{progress.objective.correct} of {progress.objective.scored} scored answers</small>
        </article>
        <article className="stat-card">
          <span>Open-ended self-rating</span>
          <strong>{progress.openEnded.averageSelfRating === null
            ? "—"
            : `${progress.openEnded.averageSelfRating} / ${progress.openEnded.maximumRating}`}</strong>
          <small>{progress.openEnded.ratedAttempts} assessed responses · self-reported</small>
        </article>
        <article className="stat-card">
          <span>Saved challenges</span>
          <strong>{progress.summary.bookmarked}</strong>
          <small>Available in your saved list</small>
        </article>
        <article className="stat-card">
          <span>Interviews completed</span>
          <strong>{progress.summary.interviewsCompleted}</strong>
          <small>{progress.summary.interviewsStarted} timed sessions started</small>
        </article>
      </section>

      <section className="dashboard-areas" aria-label="Progress by learning area">
        <div className="dashboard-section-heading">
          <div><p className="eyebrow">THREE WAYS TO THINK</p><h2>Learning areas</h2></div>
          <Link to="/thinking-lab">Browse all <span aria-hidden="true">→</span></Link>
        </div>
        <div className="dashboard-area-grid">
          {areas.map((area) => {
            const state = progress.byArea.find((item) => item.area === area.area);
            return (
              <Link className="dashboard-area" to={`/thinking-lab?area=${area.area}`} key={area.area}>
                <span>{area.challengeCount} challenges · {area.domainCount} technical domains</span>
                <strong>{areaLabels[area.area]}</strong>
                <small>{state?.completed || 0} completed · {state?.attempted || 0} attempted</small>
                <small>
                  Objective accuracy: {state?.objectiveAccuracy === null || state?.objectiveAccuracy === undefined
                    ? "not scored"
                    : `${state.objectiveAccuracy}%`}
                </small>
                <small>
                  Open-ended self-rating: {state?.rubricAverage === null || state?.rubricAverage === undefined
                    ? "not rated"
                    : `${state.rubricAverage} / 3`}
                </small>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="dashboard-difficulties" aria-label="Progress by challenge difficulty">
        <div className="dashboard-section-heading">
          <div><p className="eyebrow">PERFORMANCE BREAKDOWN</p><h2>By difficulty</h2></div>
        </div>
        <div className="dashboard-difficulty-grid">
          {progress.byDifficulty.map((item) => (
            <article className="dashboard-difficulty" key={item.difficulty}>
              <strong>{item.difficulty}</strong>
              <span>{item.completed} of {item.available} completed · {item.attempted} attempted</span>
              <small>Objective accuracy: {item.objectiveAccuracy === null
                ? "not scored"
                : `${item.objectiveAccuracy}% (${item.objectiveScored} answers)`}</small>
              <small>Open-ended self-rating: {item.rubricAverage === null
                ? "not rated"
                : `${item.rubricAverage} / 3 (${item.rubricRatings} ratings)`}</small>
            </article>
          ))}
        </div>
      </section>

      <div className="dashboard-lower-grid">
        <section className="dashboard-panel">
          <h2>Recent activity</h2>
          {progress.recent.length ? (
            <ul>
              {progress.recent.map((item, index) => (
                <li key={`${item.id}-${index}`}>
                  <Link to={`/thinking-lab/${item.slug}`}>{item.title}</Link>
                  <span>{areaLabels[item.area]} · {item.status === "submitted" ? "Completed" : "In progress"}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="dashboard-empty__copy">Your challenge attempts will appear here. Start with a short technical problem and save your reasoning as you go.</p>
          )}
        </section>

        <section className="dashboard-panel dashboard-recommendations">
          <h2>Your learning path</h2>
          <p className="dashboard-empty__copy">{recommendationData?.explanation}</p>
          {recommendationData?.weakAreas?.length > 0 && (
            <div className="dashboard-weak-areas">
              <h3>Areas to reinforce</h3>
              {recommendationData.weakAreas.map((area) => (
                <p key={area.area}>
                  {areaLabels[area.area]} · {area.averageScore}% across {area.scoredAttempts} scored attempts
                  <small>Basis: {area.evidence}; a learning signal, not a diagnosis.</small>
                </p>
              ))}
            </div>
          )}
          {recommendationData?.resumable?.length > 0 && (
            <div className="dashboard-resumable">
              <h3>Resume in progress</h3>
              {recommendationData.resumable.map((item) => (
                <p key={item.challengeId}><Link to={`/thinking-lab/${item.slug}`}>{item.title}</Link></p>
              ))}
            </div>
          )}
          {recommendationData?.learningPath?.length ? (
            <ul>
              {recommendationData.learningPath.map((item) => (
                <li key={item.challengeId}>
                  <Link to={`/thinking-lab/${item.slug}`}>{item.title}</Link>
                  <span>{areaLabels[item.area]} · {item.technicalDomain} · {item.difficulty}</span>
                  <small>{item.reason}</small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="dashboard-empty__copy">No new challenge is currently recommended. Check back after new content is reviewed.</p>
          )}
        </section>
      </div>
      {progress.needsReview.length > 0 && (
        <section className="dashboard-panel dashboard-review">
          <h2>Challenges to review</h2>
          <ul>
            {progress.needsReview.map((item) => (
              <li key={item.id}>
                <Link to={`/thinking-lab/${item.slug}`}>{item.title}</Link>
                <span>{item.reason}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {progress.learningHistory.length > 0 && (
        <section className="dashboard-panel dashboard-history">
          <h2>Learning history</h2>
          <ul>
            {progress.learningHistory.map((item) => (
              <li key={item.date}>
                <strong>{item.date}</strong>
                <span>{item.submissions} submissions</span>
                <span>{item.objectiveAccuracy === null
                  ? "No objective scores"
                  : `Objective accuracy ${item.objectiveAccuracy}%`}</span>
                <span>{item.rubricAverage === null
                  ? "No rubric ratings"
                  : `Self-rating average ${item.rubricAverage} / 3`}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="dashboard-panel dashboard-history">
        <h2>Mock interviews</h2>
        {progress.interviews.length > 0 ? (
          <ul>
            {progress.interviews.map((item) => (
              <li key={item.id}>
                <Link to={`/interviews/${item.id}`}>{item.durationMinutes}-minute session</Link>
                <span>{item.status} · {item.completedCount} / {item.questionCount} questions answered</span>
                <span>{item.objectiveAccuracy === null
                  ? "No objective score"
                  : `Objective accuracy ${item.objectiveAccuracy}%`}</span>
                <span>{item.averageSelfRating === null
                  ? "No self-ratings"
                  : `Open-ended self-rating ${item.averageSelfRating} / 3`}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="dashboard-empty__copy">
            Timed practice sessions will appear here. Objective answers and self-assessments are reported separately.
          </p>
        )}
      </section>
      <p className="dashboard-data-note">
        Challenge progress is stored in this browser’s anonymous session. It is not linked to a signed-in account or other devices.
      </p>
    </main>
  );
}

export default Dashboard;
