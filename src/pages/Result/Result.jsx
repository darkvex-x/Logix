import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQuizPreferences } from "../../context/QuizContext";
import Button from "../../components/Button/Button";
import { formatTime, getPerformance } from "../../utils/quiz";
import "./Result.css";

function Result() {
  const location = useLocation();
  const navigate = useNavigate();
  const { saveBestScore } = useQuizPreferences();
  const [review, setReview] = useState(false);
  const lastSavedResult = useRef(null);
  const resultState = location.state;
  const hasResult =
    Array.isArray(resultState?.questions) &&
    resultState.questions.length > 0 &&
    resultState.answers &&
    typeof resultState.answers === "object";
  const data = useMemo(() => {
    if (!hasResult) return null;
    return {
      questions: resultState.questions,
      answers: resultState.answers,
      timeTaken: Number.isFinite(resultState.timeTaken)
        ? resultState.timeTaken
        : 0,
    };
  }, [hasResult, resultState]);
  const stats = useMemo(() => {
    if (!data) return null;
    const correct = data.questions.filter(
      (question) => data.answers[question.id] === question.correctAnswer,
    ).length;
    const skipped = data.questions.filter(
      (question) => !data.answers[question.id],
    ).length;
    const totalPoints = data.questions.reduce(
      (sum, question) => sum + question.points,
      0,
    );
    const points = data.questions.reduce(
      (sum, question) =>
        sum +
        (data.answers[question.id] === question.correctAnswer
          ? question.points
          : 0),
      0,
    );
    const percentage = totalPoints
      ? Math.round((points / totalPoints) * 100)
      : 0;
    return {
      correct,
      skipped,
      wrong: data.questions.length - correct - skipped,
      points,
      percentage,
    };
  }, [data]);
  const performance = stats ? getPerformance(stats.percentage) : null;

  useEffect(() => {
    if (!stats || lastSavedResult.current === resultState) return;
    lastSavedResult.current = resultState;
    saveBestScore(stats.percentage);
  }, [stats, saveBestScore, resultState]);

  return (
    <main className="result-page">
      {data && stats && performance ? (
        <section className="result-card" aria-labelledby="result-heading">
          <p className="eyebrow">Quiz complete</p>
          <div className="result-score">
            <strong>
              {stats.percentage}
              <small>%</small>
            </strong>
            <span>{performance.title}</span>
          </div>
          <h1 id="result-heading">{performance.message}</h1>
          <div className="result-summary">
            <div>
              <strong>{stats.correct}</strong>
              <span>Correct</span>
            </div>
            <div>
              <strong>{stats.wrong}</strong>
              <span>Wrong</span>
            </div>
            <div>
              <strong>{stats.skipped}</strong>
              <span>Skipped</span>
            </div>
            <div>
              <strong>{formatTime(data.timeTaken)}</strong>
              <span>Time taken</span>
            </div>
          </div>
          <section
            className="performance-graph"
            aria-label="Performance summary"
          >
            <div className="performance-graph__label">
              <span>Accuracy</span>
              <strong>{stats.points} points</strong>
            </div>
            <div
              className="performance-graph__bar"
              role="progressbar"
              aria-label="Score percentage"
              aria-valuemin="0"
              aria-valuemax="100"
              aria-valuenow={stats.percentage}
            >
              <span style={{ width: `${stats.percentage}%` }} />
            </div>
            <div className="graph-legend">
              <span className="correct-dot" /> Correct
              <span className="wrong-dot" /> Incorrect or skipped
            </div>
          </section>
          <div className="result-actions">
            <Button onClick={() => navigate("/quiz")}>Try again</Button>
            <Button
              variant="secondary"
              onClick={() => setReview((current) => !current)}
            >
              {review ? "Hide review" : "Review answers"}
            </Button>
            <Link to="/">
              <Button variant="ghost">Go home</Button>
            </Link>
          </div>
          {review && (
            <div className="review-list">
              {data.questions.map((question, index) => {
                const answer = data.answers[question.id];
                const correct = answer === question.correctAnswer;
                const skipped = !answer;
                return (
                  <article key={question.id}>
                    <span
                      className={
                        correct
                          ? "review-icon review-icon--correct"
                          : "review-icon"
                      }
                    >
                      {correct ? "✓" : skipped ? "–" : "!"}
                    </span>
                    <div>
                      <small>
                        Question {index + 1} · {question.category}
                      </small>
                      <h2>{question.question}</h2>
                      <p>
                        Your answer: <b>{answer || "Skipped"}</b>
                      </p>
                      {!correct && (
                        <p>
                          Correct answer: <b>{question.correctAnswer}</b>
                        </p>
                      )}
                      <p className="review-explanation">
                        {question.explanation}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <section
          className="result-card result-card--empty"
          aria-labelledby="no-result-heading"
        >
          <p className="eyebrow">No quiz results yet</p>
          <h1 id="no-result-heading">
            Your next insight starts with a question.
          </h1>
          <p>
            Complete a practice session to see your score, timing, and answer
            review here.
          </p>
          <Button onClick={() => navigate("/quiz")}>Start a quiz</Button>
          <Link to="/">
            <Button variant="ghost">Go home</Button>
          </Link>
        </section>
      )}
    </main>
  );
}

export default Result;
