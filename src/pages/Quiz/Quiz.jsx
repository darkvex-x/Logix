import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { apiRequest } from "../../api";
import QuestionCard from "../../components/QuestionCard/QuestionCard";
import QuizHeader from "../../components/QuizHeader/QuizHeader";
import Button from "../../components/Button/Button";
import Modal from "../../components/Modal/Modal";
import { formatTime } from "../../utils/quiz";
import "./Quiz.css";

const dailyStories = [
  {
    title: "The second look",
    story: "Mira kept missing one turn in a sequence. She slowed down, wrote each step on a scrap of paper, and spotted the pattern hiding in plain sight. The next one felt less like a guess and more like a discovery.",
    note: "A little patience can reveal a lot.",
  },
  {
    title: "The wrong turn",
    story: "Arun chose the wrong answer, then traced his thinking back one step at a time. The mistake pointed straight to the rule he had overlooked. He left with something better than a point: a way to see it next time.",
    note: "Every attempt gives your thinking somewhere to grow.",
  },
  {
    title: "One more question",
    story: "Before the day began, Leena tried one small puzzle. It took a minute, then another. By the time she closed her notebook, she wasn't faster at everything—she was simply more willing to begin.",
    note: "Progress often starts smaller than you think.",
  },
  {
    title: "A different angle",
    story: "Dev was sure a puzzle had no answer. He turned the page sideways, reread the clues, and found a connection he hadn't seen before. The problem hadn't changed. His point of view had.",
    note: "A fresh angle is a skill you can practice.",
  },
  {
    title: "The quiet pattern",
    story: "Nila noticed that the best clues in her puzzle were the quiet ones: a repeated gap, a number that appeared twice. Once she learned to look for what stayed the same, the next step came naturally.",
    note: "Careful noticing is its own kind of momentum.",
  },
  {
    title: "Practice, not perfection",
    story: "Kabir set out to get every answer right. After a few sessions, he changed his goal: explain one more answer than yesterday. The scores followed, but the confidence came first.",
    note: "Build understanding one answer at a time.",
  },
  {
    title: "The small breakthrough",
    story: "A tricky question stalled Isha until she stopped trying to solve the whole thing at once. One clue, one comparison, one next step—and suddenly the pieces fit together.",
    note: "Big insights are often made of small steps.",
  },
];

function getDailyStory() {
  const now = new Date();
  const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
  return { ...dailyStories[((day % dailyStories.length) + dailyStories.length) % dailyStories.length], day: now };
}

function readSavedProgress(quizId) {
  try {
    return JSON.parse(localStorage.getItem(`logix-practice-${quizId}`) || "{}");
  } catch {
    return {};
  }
}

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
  const [screen, setScreen] = useState("welcome");
  const [latestResult, setLatestResult] = useState(null);
  const story = useMemo(() => getDailyStory(), []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [categories, current] = await Promise.all([
          apiRequest("/api/categories"),
          apiRequest("/api/quizzes/current"),
        ]);
        if (cancelled) return;
        setCatalog(categories);
        const attempt = current.attempt;
        if (attempt?.status === "active") {
          const saved = readSavedProgress(attempt.quizId);
          const savedIndex = Number.isSafeInteger(saved.index) && saved.index >= 0
            ? saved.index
            : 0;
          const savedElapsed = Number.isSafeInteger(saved.elapsed) && saved.elapsed >= 0
            ? saved.elapsed
            : 0;
          setQuizId(attempt.quizId);
          setActiveQuestions(attempt.questions);
          setFeedback(attempt.feedback || {});
          setAnswers(saved.answers && typeof saved.answers === "object" && !Array.isArray(saved.answers)
            ? saved.answers
            : {});
          setIndex(Math.min(savedIndex, attempt.questions.length - 1));
          setElapsed(Math.max(savedElapsed, attempt.elapsedSeconds || 0));
          setScreen("active");
        } else if (attempt?.status === "finished") {
          setLatestResult(attempt.result);
          setScreen("welcome");
        }
      } catch (requestError) {
        if (!cancelled) setError(requestError.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (screen !== "active" || !quizId) return undefined;
    const id = setInterval(() => setElapsed((seconds) => seconds + 1), 1000);
    return () => clearInterval(id);
  }, [screen, quizId]);

  useEffect(() => {
    if (screen !== "active" || !quizId) return;
    const pendingAnswers = Object.fromEntries(
      Object.entries(answers).filter(([id]) => !feedback[id]),
    );
    localStorage.setItem(`logix-practice-${quizId}`, JSON.stringify({
      index,
      answers: pendingAnswers,
      elapsed,
    }));
  }, [answers, elapsed, feedback, index, quizId, screen]);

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
      setLatestResult(null);
      setShowRestart(false);
      setScreen("active");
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
      localStorage.removeItem(`logix-practice-${quizId}`);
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

  if (loading) {
    return <main className="quiz-page"><div className="quiz-page__content"><p role="status">Preparing your practice…</p></div></main>;
  }

  if (error && screen !== "active" && !latestResult) {
    return (
      <main className="quiz-page"><div className="quiz-page__content">
        <section className="empty-state" role="alert"><h1>Practice unavailable</h1><p>{error}</p><Button onClick={() => window.location.reload()}>Try again</Button></section>
      </div></main>
    );
  }

  if (screen === "welcome") {
    const dateLabel = story.day.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
    return (
      <main className="quiz-page quiz-page--welcome">
        <div className="quiz-page__content">
          {error && <p className="quiz-error" role="alert">{error}</p>}
          <section className="practice-welcome" aria-labelledby="practice-title">
            <div className="practice-welcome__copy">
              <p className="practice-eyebrow"><span aria-hidden="true">✳</span> YOUR DAILY MOMENT OF CLARITY</p>
              <h1 id="practice-title">A little practice.<br /><span>A lot more possibility.</span></h1>
              <p className="practice-welcome__intro">Make space for a sharper thought. Work through a fresh set of questions, learn from each answer, and let small wins add up.</p>
              <div className="practice-benefits" aria-label="What practice helps you build">
                <span><i aria-hidden="true">↗</i> Think more clearly</span>
                <span><i aria-hidden="true">◎</i> Learn from every answer</span>
              </div>
              <div className="practice-welcome__actions">
                <Button className="practice-start" onClick={() => startAttempt(category, "All", true)} disabled={loading}>
                  Start practicing <span aria-hidden="true">→</span>
                </Button>
                <span className="practice-session-note">A new random set, whenever you're ready.</span>
              </div>
              {initialCategory !== "All" && <p className="practice-category-note">Starting from your Crux selection: <strong>{initialCategory}</strong></p>}
            </div>
            <aside className="daily-story" aria-labelledby="daily-story-title">
              <div className="daily-story__topline"><span>THE DAILY SPARK</span><span>{dateLabel}</span></div>
              <div className="daily-story__mark" aria-hidden="true"><span>“</span><i>✳</i></div>
              <p className="daily-story__label">A SMALL STORY FOR YOUR NEXT BIG IDEA</p>
              <h2 id="daily-story-title">{story.title}</h2>
              <p className="daily-story__text">{story.story}</p>
              <p className="daily-story__note"><span aria-hidden="true">✦</span> {story.note}</p>
              <div className="daily-story__index" aria-hidden="true"><span /><span /><span /></div>
            </aside>
          </section>

          <section className="practice-method" aria-label="How practice works">
            <div><span className="practice-method__number">01</span><p><strong>Try a question</strong><small>Take it at your own pace.</small></p></div>
            <span className="practice-method__divider" aria-hidden="true" />
            <div><span className="practice-method__number">02</span><p><strong>See the thinking</strong><small>Get clear feedback as you go.</small></p></div>
            <span className="practice-method__divider" aria-hidden="true" />
            <div><span className="practice-method__number">03</span><p><strong>Build your rhythm</strong><small>Small steps count.</small></p></div>
          </section>

          {latestResult && (
            <section className="practice-last-session" aria-label="Latest completed practice">
              <div className="practice-last-session__badge" aria-hidden="true">✓</div>
              <div className="practice-last-session__copy">
                <span>YOUR LATEST PRACTICE</span>
                <strong>{latestResult.stats.percentage}% <small>· {latestResult.stats.correct} correct of {latestResult.questions.length}</small></strong>
              </div>
              <Button variant="secondary" onClick={() => navigate("/result", { state: { result: latestResult } })}>Review answers <span aria-hidden="true">→</span></Button>
            </section>
          )}
        </div>
      </main>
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
