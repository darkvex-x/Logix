import { useEffect, useRef, useState } from "react";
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
  const result = location.state?.result;
  const stats = result?.stats;
  const hasResult =
    Array.isArray(result?.questions) &&
    result.questions.length > 0 &&
    stats &&
    Number.isFinite(stats.percentage);
  const performance = hasResult ? getPerformance(stats.percentage) : null;

  useEffect(() => {
    if (!hasResult || lastSavedResult.current === result) return;
    lastSavedResult.current = result;
    saveBestScore(stats.percentage);
  }, [hasResult, result, saveBestScore, stats?.percentage]);

  return (
    <main className="result-page">
      {hasResult && performance ? (
        <section className="result-card" aria-labelledby="result-heading">
          <p className="eyebrow">Quiz complete</p>
          <div className="result-score"><strong>{stats.percentage}<small>%</small></strong><span>{performance.title}</span></div>
          <h1 id="result-heading">{performance.message}</h1>
          <div className="result-summary">
            <div><strong>{stats.correct}</strong><span>Correct</span></div>
            <div><strong>{stats.wrong}</strong><span>Wrong</span></div>
            <div><strong>{stats.skipped}</strong><span>Skipped</span></div>
            <div><strong>{formatTime(result.timeTaken)}</strong><span>Time taken</span></div>
          </div>
          <section className="performance-graph" aria-label="Performance summary">
            <div className="performance-graph__label"><span>Accuracy</span><strong>{stats.points} / {stats.totalPoints} points</strong></div>
            <div className="performance-graph__bar" role="progressbar" aria-label="Score percentage" aria-valuemin="0" aria-valuemax="100" aria-valuenow={stats.percentage}><span style={{ width: `${stats.percentage}%` }} /></div>
            <div className="graph-legend"><span className="correct-dot" /> Correct <span className="wrong-dot" /> Incorrect or skipped</div>
          </section>
          <div className="result-actions">
            <Button onClick={() => navigate("/quiz")}>Try again</Button>
            <Button variant="secondary" onClick={() => setReview((current) => !current)}>{review ? "Hide review" : "Review answers"}</Button>
            <Link to="/"><Button variant="ghost">Go home</Button></Link>
          </div>
          {review && (
            <div className="review-list">
              {result.questions.map((question, index) => (
                <article key={question.id}>
                  <span className={question.isCorrect ? "review-icon review-icon--correct" : "review-icon"}>{question.isCorrect ? "✓" : question.skipped ? "–" : "!"}</span>
                  <div>
                    <small>Question {index + 1} · {question.category}</small>
                    <h2>{question.question}</h2>
                    <p>Your answer: <b>{question.selectedAnswer || "Skipped"}</b></p>
                    {!question.isCorrect && <p>Correct answer: <b>{question.correctAnswer}</b></p>}
                    <p className="review-explanation">{question.explanation}</p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="result-card result-card--empty" aria-labelledby="no-result-heading">
          <p className="eyebrow">No quiz results yet</p>
          <h1 id="no-result-heading">Your next insight starts with a question.</h1>
          <p>Complete a practice session to see your score, timing, and answer review here.</p>
          <Button onClick={() => navigate("/quiz")}>Start a quiz</Button>
          <Link to="/"><Button variant="ghost">Go home</Button></Link>
        </section>
      )}
    </main>
  );
}

export default Result;
