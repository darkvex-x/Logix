import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { apiRequest } from "../../api";
import QuestionCard from "../../components/QuestionCard/QuestionCard";
import QuizHeader from "../../components/QuizHeader/QuizHeader";
import Button from "../../components/Button/Button";
import Modal from "../../components/Modal/Modal";
import { formatTime } from "../../utils/quiz";
import "./Quiz.css";

function Quiz() {
  const navigate = useNavigate();
  const location = useLocation();
  const initialCategory = new URLSearchParams(location.search).get("category") || "All";
  const [catalog, setCatalog] = useState([]);
  const [category, setCategory] = useState(initialCategory);
  const [difficulty, setDifficulty] = useState("All");
  const [random, setRandom] = useState(false);
  const [activeQuestions, setActiveQuestions] = useState([]);
  const [quizId, setQuizId] = useState("");
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [feedback, setFeedback] = useState({});
  const [elapsed, setElapsed] = useState(0);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [showRestart, setShowRestart] = useState(false);
  const [showFinish, setShowFinish] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const categories = await apiRequest("/api/categories");
        const attempt = await apiRequest("/api/quizzes", {
          method: "POST",
          body: JSON.stringify({ category: initialCategory, difficulty: "All", random: false }),
        });
        if (!cancelled) {
          setCatalog(categories);
          setQuizId(attempt.quizId);
          setActiveQuestions(attempt.questions);
        }
      } catch (requestError) {
        if (!cancelled) setError(requestError.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [initialCategory]);

  useEffect(() => {
    if (!activeQuestions.length) return undefined;
    const id = setInterval(() => setElapsed((seconds) => seconds + 1), 1000);
    return () => clearInterval(id);
  }, [activeQuestions.length]);

  const question = activeQuestions[index];
  const answeredCount = Object.keys(feedback).length;
  const score = useMemo(
    () =>
      activeQuestions.reduce(
        (total, item) =>
          total + (feedback[item.id]?.isCorrect ? item.points : 0),
        0,
      ),
    [activeQuestions, feedback],
  );

  const startAttempt = async (nextCategory = category, nextDifficulty = difficulty, nextRandom = random) => {
    setLoading(true);
    setError("");
    try {
      const attempt = await apiRequest("/api/quizzes", {
        method: "POST",
        body: JSON.stringify({
          category: nextCategory,
          difficulty: nextDifficulty,
          random: nextRandom,
        }),
      });
      setQuizId(attempt.quizId);
      setActiveQuestions(attempt.questions);
      setIndex(0);
      setAnswers({});
      setFeedback({});
      setElapsed(0);
      setShowRestart(false);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  const select = (option) => {
    if (!question || feedback[question.id]) return;
    setAnswers((current) => ({ ...current, [question.id]: option }));
  };

  const submitAnswer = async (selectedOption) => {
    if (!question || !quizId || pending || feedback[question.id]) return;
    setPending(String(question.id));
    setError("");
    try {
      const response = await apiRequest(`/api/quizzes/${quizId}/answers`, {
        method: "POST",
        body: JSON.stringify({ questionId: question.id, selectedOption }),
      });
      setFeedback((current) => ({ ...current, [question.id]: response }));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setPending("");
    }
  };

  const skip = async () => {
    if (!question) return;
    setAnswers((current) => ({ ...current, [question.id]: "" }));
    await submitAnswer(null);
  };

  const finish = async () => {
    if (!quizId || pending) return;
    setPending("finish");
    setError("");
    try {
      const result = await apiRequest(`/api/quizzes/${quizId}/finish`, {
        method: "POST",
        body: JSON.stringify({ timeTaken: elapsed }),
      });
      setShowFinish(false);
      navigate("/result", { state: { result } });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setPending("");
    }
  };

  const getQuestionStatus = (item) => {
    const state = feedback[item.id];
    if (!state) return answers[item.id] ? "selected" : "unanswered";
    if (state.skipped) return "skipped";
    return state.isCorrect ? "correct" : "incorrect";
  };

  if (loading && !activeQuestions.length) {
    return <main className="quiz-page"><div className="quiz-page__content"><p role="status">Preparing your quiz…</p></div></main>;
  }

  if (error && !activeQuestions.length) {
    return (
      <main className="quiz-page"><div className="quiz-page__content">
        <section className="empty-state" role="alert"><h1>Quiz unavailable</h1><p>{error}</p><Button onClick={() => startAttempt()}>Try again</Button></section>
      </div></main>
    );
  }

  return (
    <main className="quiz-page">
      <div className="quiz-page__content">
        {question && (
          <QuizHeader
            currentQuestion={index + 1}
            totalQuestions={activeQuestions.length}
            answeredCount={answeredCount}
            score={score}
            elapsed={formatTime(elapsed)}
          />
        )}
        <section className="quiz-controls" aria-label="Quiz filters">
          <label>
            <span>Category</span>
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option>All</option>
              {catalog.map((item) => <option key={item.name}>{item.name}</option>)}
            </select>
          </label>
          <label>
            <span>Difficulty</span>
            <select value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
              <option>All</option><option>Easy</option><option>Medium</option><option>Hard</option>
            </select>
          </label>
          <label className="random-toggle">
            <input type="checkbox" checked={random} onChange={(event) => setRandom(event.target.checked)} />
            <span>Random order</span>
          </label>
          <Button type="button" variant="secondary" onClick={() => startAttempt()} disabled={loading}>
            {loading ? "Starting…" : "Start with filters"}
          </Button>
        </section>
        {error && <p className="quiz-error" role="alert">{error}</p>}

        {question ? (
          <>
            <div className="quiz-page__question-row">
              <p className="quiz-page__timer"><span aria-hidden="true">◷</span> {formatTime(elapsed)} elapsed</p>
              <Button type="button" variant="ghost" onClick={() => setShowFinish(true)}>Finish quiz</Button>
            </div>
            <QuestionCard
              question={question}
              questionNumber={index + 1}
              selectedOption={answers[question.id] || ""}
              feedback={feedback[question.id]}
              isSubmitting={pending === String(question.id)}
              onSelectOption={select}
              onSubmit={() => submitAnswer(answers[question.id])}
            />
            <nav className="question-navigator" aria-label="Question navigation">
              <div className="question-navigator__heading">
                <h2>Question list</h2><span>{answeredCount} of {activeQuestions.length} checked</span>
              </div>
              <div className="question-navigator__items">
                {activeQuestions.map((item, questionIndex) => {
                  const status = getQuestionStatus(item);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`question-navigator__item question-navigator__item--${status}${questionIndex === index ? " is-current" : ""}`}
                      onClick={() => setIndex(questionIndex)}
                      aria-label={`Question ${questionIndex + 1}: ${status}`}
                      aria-current={questionIndex === index ? "step" : undefined}
                    >{questionIndex + 1}</button>
                  );
                })}
              </div>
              <div className="question-navigator__legend" aria-label="Question status key">
                <span><i className="question-navigator__dot question-navigator__dot--unanswered" /> Not answered</span>
                <span><i className="question-navigator__dot question-navigator__dot--correct" /> Correct</span>
                <span><i className="question-navigator__dot question-navigator__dot--incorrect" /> Incorrect</span>
                <span><i className="question-navigator__dot question-navigator__dot--skipped" /> Skipped</span>
              </div>
            </nav>
            <div className="quiz-page__navigation">
              <Button variant="secondary" type="button" onClick={() => setIndex((current) => current - 1)} disabled={index === 0}>← Previous</Button>
              <div>
                {!feedback[question.id] && <Button variant="ghost" type="button" onClick={skip} disabled={Boolean(pending)}>Skip</Button>}
                <Button variant="danger" type="button" onClick={() => setShowRestart(true)}>Restart</Button>
              </div>
              <Button type="button" onClick={() => setIndex((current) => current + 1)} disabled={index === activeQuestions.length - 1}>Next →</Button>
            </div>
          </>
        ) : (
          <section className="empty-state">
            <span className="empty-state__mark" aria-hidden="true">∅</span>
            <h1>No matching questions</h1>
            <p>There aren’t any questions for this filter combination. Try another category or difficulty.</p>
            <Button onClick={() => { setCategory("All"); setDifficulty("All"); }}>Clear filters</Button>
          </section>
        )}
      </div>

      <Modal isOpen={showRestart} title="Restart this quiz?" onClose={() => setShowRestart(false)}>
        <p>A fresh server-side attempt will be started and your current answers will be cleared.</p>
        <div className="modal-actions">
          <Button variant="secondary" onClick={() => setShowRestart(false)}>Keep going</Button>
          <Button variant="danger" onClick={() => startAttempt()}>Restart quiz</Button>
        </div>
      </Modal>
      <Modal isOpen={showFinish} title="Finish this quiz?" onClose={() => setShowFinish(false)}>
        <p>{activeQuestions.length - answeredCount} unchecked question{activeQuestions.length - answeredCount === 1 ? "" : "s"} will be counted as skipped. Final answers and explanations are returned only after finishing.</p>
        <div className="modal-actions">
          <Button variant="secondary" onClick={() => setShowFinish(false)}>Keep practicing</Button>
          <Button onClick={finish} disabled={pending === "finish"}>{pending === "finish" ? "Finishing…" : "View results"}</Button>
        </div>
      </Modal>
    </main>
  );
}

export default Quiz;
