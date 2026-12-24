import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuizPreferences } from "../../context/QuizContext";
import questions, { categories } from "../../data/questions";
import "./Landing.css";

const tabs = ["Questions", "Categories", "Bookmarks"];
const difficulties = ["All levels", "Easy", "Medium", "Hard"];

function quizLink(category) {
  return category ? `/quiz?category=${encodeURIComponent(category)}` : "/quiz";
}

function BookmarkButton({ question, bookmarks, toggleBookmark }) {
  const isBookmarked = bookmarks.includes(question.id);
  return (
    <button
      className={`bookmark-button${isBookmarked ? " is-bookmarked" : ""}`}
      type="button"
      onClick={() => toggleBookmark(question.id)}
      aria-label={`${isBookmarked ? "Remove" : "Save"} question ${question.id}`}
      aria-pressed={isBookmarked}
      title={isBookmarked ? "Remove bookmark" : "Save question"}
    >
      {isBookmarked ? "★" : "☆"}
    </button>
  );
}

function QuestionCard({ question, bookmarks, toggleBookmark, index }) {
  return (
    <article className={`practice-card practice-card--tone-${index % 5}`}>
      <div className="practice-card__preview">
        <span className="practice-card__eyebrow">
          LOGIX <i /> QUESTION {String(question.id).padStart(2, "0")}
        </span>
        <p className="practice-card__prompt">{question.question}</p>
        <div className="practice-card__options" aria-hidden="true">
          {question.options.slice(0, 3).map((option) => (
            <span key={option}>{option}</span>
          ))}
        </div>
        <Link
          className="practice-card__play"
          to={quizLink(question.category)}
          aria-label={`Practice ${question.category}`}
        >
          <span />
        </Link>
        <span className="practice-card__time">{question.difficulty}</span>
      </div>
      <div className="practice-card__body">
        <div className="practice-card__heading">
          <h2>{question.category}</h2>
          <BookmarkButton
            question={question}
            bookmarks={bookmarks}
            toggleBookmark={toggleBookmark}
          />
        </div>
        <p>
          {question.points} points <span aria-hidden="true">·</span>{" "}
          {question.options.length} choices
        </p>
        <Link className="practice-card__link" to={quizLink(question.category)}>
          Practice this topic <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  );
}

function CategoryCard({ category, items, index }) {
  const sample = items[0];
  const difficultyCount = [...new Set(items.map((item) => item.difficulty))]
    .length;

  return (
    <article className={`practice-card practice-card--tone-${index % 5}`}>
      <div className="practice-card__preview">
        <span className="practice-card__eyebrow">
          LOGIX <i /> TOPIC {String(index + 1).padStart(2, "0")}
        </span>
        <p className="practice-card__prompt">{sample.question}</p>
        <div className="practice-card__options" aria-hidden="true">
          {sample.options.slice(0, 3).map((option) => (
            <span key={option}>{option}</span>
          ))}
        </div>
        <Link
          className="practice-card__play"
          to={quizLink(category)}
          aria-label={`Start ${category} practice`}
        >
          <span />
        </Link>
        <span className="practice-card__time">
          {items.length} {items.length === 1 ? "question" : "questions"}
        </span>
      </div>
      <div className="practice-card__body">
        <div className="practice-card__heading">
          <h2>{category}</h2>
          <span className="difficulty-mark">{difficultyCount} levels</span>
        </div>
        <p>
          {items.length} curated{" "}
          {items.length === 1 ? "challenge" : "challenges"}{" "}
          <span aria-hidden="true">·</span> {sample.points} points each
        </p>
        <Link className="practice-card__link" to={quizLink(category)}>
          Practice this topic <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  );
}

function Landing() {
  const [activeTab, setActiveTab] = useState("Questions");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("recommended");
  const [difficulty, setDifficulty] = useState("All levels");
  const { bestScore, bookmarks, toggleBookmark } = useQuizPreferences();

  const matchingQuestions = useMemo(() => {
    const query = search.trim().toLowerCase();
    return questions
      .filter(
        (question) =>
          difficulty === "All levels" || question.difficulty === difficulty,
      )
      .filter((question) =>
        `${question.question} ${question.category} ${question.options.join(" ")}`
          .toLowerCase()
          .includes(query),
      )
      .filter(
        (question) =>
          activeTab !== "Bookmarks" || bookmarks.includes(question.id),
      )
      .sort((first, second) => {
        if (sort === "alphabetical")
          return first.category.localeCompare(second.category);
        if (sort === "points") return second.points - first.points;
        return first.id - second.id;
      });
  }, [activeTab, bookmarks, difficulty, search, sort]);

  const matchingCategories = useMemo(() => {
    return categories
      .map((category) => ({
        category,
        items: matchingQuestions.filter(
          (question) => question.category === category,
        ),
      }))
      .filter(({ items }) => items.length)
      .sort((first, second) => {
        if (sort === "alphabetical")
          return first.category.localeCompare(second.category);
        if (sort === "points") {
          const firstPoints = first.items.reduce(
            (total, question) => total + question.points,
            0,
          );
          const secondPoints = second.items.reduce(
            (total, question) => total + question.points,
            0,
          );
          return secondPoints - firstPoints;
        }
        return (
          categories.indexOf(first.category) -
          categories.indexOf(second.category)
        );
      });
  }, [matchingQuestions, sort]);

  const resultCount =
    activeTab === "Categories"
      ? matchingCategories.length
      : matchingQuestions.length;
  const resultLabel = activeTab === "Categories" ? "topics" : "questions";

  return (
    <main className="practice-page">
      <div className="practice-shell">
        <nav className="practice-tabs" aria-label="Practice views">
          {tabs.map((tab) => (
            <button
              className={`practice-tab${activeTab === tab ? " practice-tab--active" : ""}`}
              type="button"
              key={tab}
              onClick={() => setActiveTab(tab)}
              aria-pressed={activeTab === tab}
            >
              {tab}
              {tab === "Bookmarks" && bookmarks.length > 0 && (
                <span className="practice-tab__count">{bookmarks.length}</span>
              )}
            </button>
          ))}
        </nav>

        <header className="practice-heading">
          <div>
            <p className="practice-kicker">
              Think clearly. Get better every day.
            </p>
            <h1>Logic, one question at a time.</h1>
            <p className="practice-subtitle">
              Short reasoning challenges, clear explanations, and steady
              progress at your pace.
            </p>
          </div>
          <div className="practice-score">
            <span>Best score</span>
            <strong>{bestScore}%</strong>
          </div>
        </header>

        <section
          className="practice-filters"
          aria-label="Filter practice questions"
        >
          <label className="practice-field practice-field--search">
            <span>Search questions</span>
            <span className="practice-search">
              <span className="practice-search__icon" aria-hidden="true" />
              <input
                type="search"
                placeholder="Try a topic or question"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </span>
          </label>
          <label className="practice-field">
            <span>Sort</span>
            <span className="practice-select">
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value)}
              >
                <option value="recommended">Recommended</option>
                <option value="alphabetical">A to Z</option>
                <option value="points">Highest points</option>
              </select>
              <i aria-hidden="true" />
            </span>
          </label>
          <label className="practice-field">
            <span>Difficulty</span>
            <span className="practice-select">
              <select
                value={difficulty}
                onChange={(event) => setDifficulty(event.target.value)}
              >
                {difficulties.map((level) => (
                  <option key={level}>{level}</option>
                ))}
              </select>
              <i aria-hidden="true" />
            </span>
          </label>
        </section>

        <div className="practice-results">
          <p aria-live="polite">
            {resultCount
              ? `Showing ${resultCount} ${resultLabel}`
              : `No ${resultLabel} match these filters`}
          </p>
          {activeTab !== "Bookmarks" && (
            <button
              type="button"
              className="practice-quick-link"
              onClick={() =>
                setActiveTab(
                  activeTab === "Questions" ? "Categories" : "Questions",
                )
              }
            >
              View {activeTab === "Questions" ? "topics" : "questions"}{" "}
              <span aria-hidden="true">→</span>
            </button>
          )}
        </div>

        {activeTab === "Categories" ? (
          matchingCategories.length ? (
            <section className="practice-grid" aria-label="Logic topics">
              {matchingCategories.map(({ category, items }, index) => (
                <CategoryCard
                  key={category}
                  category={category}
                  items={items}
                  index={index}
                />
              ))}
            </section>
          ) : (
            <div className="practice-empty">
              <strong>No topics found.</strong>
              <span>Try another search or difficulty.</span>
            </div>
          )
        ) : matchingQuestions.length ? (
          <section
            className="practice-grid"
            aria-label={
              activeTab === "Bookmarks"
                ? "Bookmarked questions"
                : "Logic questions"
            }
          >
            {matchingQuestions.map((question, index) => (
              <QuestionCard
                key={question.id}
                question={question}
                bookmarks={bookmarks}
                toggleBookmark={toggleBookmark}
                index={index}
              />
            ))}
          </section>
        ) : (
          <div className="practice-empty">
            <strong>
              {activeTab === "Bookmarks"
                ? "No saved questions yet."
                : "No questions found."}
            </strong>
            <span>
              {activeTab === "Bookmarks"
                ? "Save a question with the star to find it here."
                : "Try a different search or difficulty."}
            </span>
          </div>
        )}
      </div>
    </main>
  );
}

export default Landing;
