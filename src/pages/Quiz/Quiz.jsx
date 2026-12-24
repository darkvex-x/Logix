/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import questions from "../../data/questions";
import QuestionCard from "../../components/QuestionCard/QuestionCard";
import QuizHeader from "../../components/QuizHeader/QuizHeader";
import Button from "../../components/Button/Button";
import Modal from "../../components/Modal/Modal";
import Toast from "../../components/Toast/Toast";
import { formatTime, shuffle } from "../../utils/quiz";
import "./Quiz.css";

function Quiz() {
  const navigate = useNavigate();
  const location = useLocation();
  const query = new URLSearchParams(location.search);
  const initialCategory = query.get("category") || "All";
  const [category, setCategory] = useState(initialCategory);
  const [difficulty, setDifficulty] = useState("All");
  const [random, setRandom] = useState(false);
  const [activeQuestions, setActiveQuestions] = useState([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [submitted, setSubmitted] = useState({});
  const [elapsed, setElapsed] = useState(0);
  const [showRestart, setShowRestart] = useState(false);
  const [showFinish, setShowFinish] = useState(false);
  const [toast, setToast] = useState("");

  const filtered = useMemo(
    () =>
      questions.filter(
        (question) =>
          (category === "All" || question.category === category) &&
          (difficulty === "All" || question.difficulty === difficulty),
      ),
    [category, difficulty],
  );

  useEffect(() => {
    setActiveQuestions(random ? shuffle(filtered) : filtered);
    setIndex(0);
    setAnswers({});
    setSubmitted({});
    setElapsed(0);
  }, [filtered, random]);

  useEffect(() => {
    const id = setInterval(() => setElapsed((seconds) => seconds + 1), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const saved = JSON.parse(
      localStorage.getItem("logix-active-quiz") || "null",
    );
    if (saved?.ids?.length)
      setToast("A previous quiz was found. Start a new quiz to reset it.");
  }, []);

  useEffect(() => {
    localStorage.setItem(
      "logix-active-quiz",
      JSON.stringify({
        ids: activeQuestions.map((question) => question.id),
        answers,
        submitted,
        elapsed,
      }),
    );
  }, [activeQuestions, answers, submitted, elapsed]);

  const question = activeQuestions[index];
  const answeredCount = activeQuestions.filter(
    (item) => submitted[item.id],
  ).length;
  const score = useMemo(
    () =>
      activeQuestions.reduce(
        (total, item) =>
          total +
          (submitted[item.id] && answers[item.id] === item.correctAnswer
            ? item.points
            : 0),
        0,
      ),
    [activeQuestions, answers, submitted],
  );

  const select = (option) =>
    setAnswers((current) => ({ ...current, [question.id]: option }));
  const submit = () =>
    setSubmitted((current) => ({ ...current, [question.id]: true }));
  const skip = () => {
    setAnswers((current) => ({ ...current, [question.id]: "" }));
    setSubmitted((current) => ({ ...current, [question.id]: true }));
    setToast("Question skipped — you can review it later.");
  };
  const finish = () => {
    const finalAnswers = Object.fromEntries(
      activeQuestions.map((item) => [
        item.id,
        submitted[item.id] ? answers[item.id] || "" : "",
      ]),
    );
    localStorage.removeItem("logix-active-quiz");
    navigate("/result", {
      state: {
        questions: activeQuestions,
        answers: finalAnswers,
        timeTaken: elapsed,
      },
    });
  };
  const reset = () => {
    setAnswers({});
    setSubmitted({});
    setIndex(0);
    setElapsed(0);
    setShowRestart(false);
  };
  const goToQuestion = (questionIndex) => setIndex(questionIndex);
  const getQuestionStatus = (item) => {
    if (!submitted[item.id])
      return answers[item.id] ? "selected" : "unanswered";
    if (!answers[item.id]) return "skipped";
    return answers[item.id] === item.correctAnswer ? "correct" : "incorrect";
  };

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
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option>All</option>
              {[...new Set(questions.map((item) => item.category))].map(
                (item) => (
                  <option key={item}>{item}</option>
                ),
              )}
            </select>
          </label>
          <label>
            <span>Difficulty</span>
            <select
              value={difficulty}
              onChange={(event) => setDifficulty(event.target.value)}
            >
              <option>All</option>
              <option>Easy</option>
              <option>Medium</option>
              <option>Hard</option>
            </select>
          </label>
          <label className="random-toggle">
            <input
              type="checkbox"
              checked={random}
              onChange={(event) => setRandom(event.target.checked)}
            />
            <span>Random order</span>
          </label>
        </section>

        {question ? (
          <>
            <div className="quiz-page__question-row">
              <p className="quiz-page__timer">
                <span aria-hidden="true">◷</span> {formatTime(elapsed)} elapsed
              </p>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setShowFinish(true)}
              >
                Finish quiz
              </Button>
            </div>

            <QuestionCard
              question={question}
              questionNumber={index + 1}
              selectedOption={answers[question.id] || ""}
              isSubmitted={Boolean(submitted[question.id])}
              onSelectOption={select}
              onSubmit={submit}
            />

            <nav
              className="question-navigator"
              aria-label="Question navigation"
            >
              <div className="question-navigator__heading">
                <h2>Question list</h2>
                <span>
                  {answeredCount} of {activeQuestions.length} checked
                </span>
              </div>
              <div className="question-navigator__items">
                {activeQuestions.map((item, questionIndex) => {
                  const status = getQuestionStatus(item);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`question-navigator__item question-navigator__item--${status}${questionIndex === index ? " is-current" : ""}`}
                      onClick={() => goToQuestion(questionIndex)}
                      aria-label={`Question ${questionIndex + 1}: ${status}`}
                      aria-current={
                        questionIndex === index ? "step" : undefined
                      }
                    >
                      {questionIndex + 1}
                    </button>
                  );
                })}
              </div>
              <div
                className="question-navigator__legend"
                aria-label="Question status key"
              >
                <span>
                  <i className="question-navigator__dot question-navigator__dot--unanswered" />{" "}
                  Not answered
                </span>
                <span>
                  <i className="question-navigator__dot question-navigator__dot--correct" />{" "}
                  Correct
                </span>
                <span>
                  <i className="question-navigator__dot question-navigator__dot--incorrect" />{" "}
                  Incorrect
                </span>
                <span>
                  <i className="question-navigator__dot question-navigator__dot--skipped" />{" "}
                  Skipped
                </span>
              </div>
            </nav>

            <div className="quiz-page__navigation">
              <Button
                variant="secondary"
                type="button"
                onClick={() => setIndex((current) => current - 1)}
                disabled={index === 0}
              >
                ← Previous
              </Button>
              <div>
                {!submitted[question.id] && (
                  <Button variant="ghost" type="button" onClick={skip}>
                    Skip
                  </Button>
                )}
                <Button
                  variant="danger"
                  type="button"
                  onClick={() => setShowRestart(true)}
                >
                  Restart
                </Button>
              </div>
              <Button
                type="button"
                onClick={() => setIndex((current) => current + 1)}
                disabled={index === activeQuestions.length - 1}
              >
                Next →
              </Button>
            </div>
          </>
        ) : (
          <section className="empty-state">
            <span className="empty-state__mark" aria-hidden="true">
              ∅
            </span>
            <h1>No matching questions</h1>
            <p>
              There aren’t any questions for this filter combination. Try
              another category or difficulty.
            </p>
            <Button
              onClick={() => {
                setCategory("All");
                setDifficulty("All");
              }}
            >
              Clear filters
            </Button>
          </section>
        )}
      </div>

      <Modal
        isOpen={showRestart}
        title="Restart this quiz?"
        onClose={() => setShowRestart(false)}
      >
        <p>Your current answers and timer will be cleared.</p>
        <div className="modal-actions">
          <Button variant="secondary" onClick={() => setShowRestart(false)}>
            Keep going
          </Button>
          <Button variant="danger" onClick={reset}>
            Restart quiz
          </Button>
        </div>
      </Modal>
      <Modal
        isOpen={showFinish}
        title="Finish this quiz?"
        onClose={() => setShowFinish(false)}
      >
        <p>
          {answeredCount < activeQuestions.length
            ? `${activeQuestions.length - answeredCount} question${activeQuestions.length - answeredCount === 1 ? "" : "s"} not checked will be counted as skipped.`
            : "You’ve checked every question. Your score and answer review are ready."}
        </p>
        <div className="modal-actions">
          <Button variant="secondary" onClick={() => setShowFinish(false)}>
            Keep practicing
          </Button>
          <Button onClick={finish}>View results</Button>
        </div>
      </Modal>
      <Toast message={toast} />
    </main>
  );
}

export default Quiz;
