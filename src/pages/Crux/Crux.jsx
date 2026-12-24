import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../../api";
import { useQuizPreferences } from "../../context/QuizContext";
import "./Crux.css";

const BOOKMARKS_BATCH_SIZE = 100;

const descriptions = {
  "Number Series": "Find the rule behind a sequence and predict what comes next.",
  "Logical Reasoning":
    "Use facts and careful deduction to decide which conclusions follow.",
  "Coding-Decoding":
    "Discover the pattern that transforms letters, words, or numbers.",
  "Direction Sense":
    "Track turns and movement to work out positions and directions.",
  "Blood Relations":
    "Connect family relationships and identify how people are related.",
  "Alphabet Series":
    "Spot letter sequences and work out the next step in the pattern.",
  Syllogism:
    "Evaluate statements and determine which conclusions are logically valid.",
  "Pattern Recognition":
    "Notice repeating shapes and sequences to complete a visual pattern.",
  "Seating Arrangement":
    "Use positional clues to place people and objects in order.",
  Analogy:
    "Recognize the relationship between one pair and apply it to another.",
  "Clock Problems":
    "Reason about time, clock hands, and the angles they form.",
  "Calendar Problems":
    "Use dates and repeating weekly cycles to calculate calendar outcomes.",
  "Mathematical Logic":
    "Apply number properties and structured reasoning to solve problems.",
  Puzzle:
    "Combine constraints and clues to find a consistent solution.",
};

const challengeFormats = {
  "Number Series": [
    ["Sequence spotting", "Track how a number pattern changes from step to step."],
    ["Rule recognition", "Identify a consistent operation or relationship."],
    ["Pattern continuation", "Apply an established pattern to a new position."],
  ],
  "Logical Reasoning": [
    ["Deductive reasoning", "Use given facts to assess what must follow."],
    ["Classification", "Group information by shared properties."],
    ["Constraint analysis", "Check which possibilities fit all stated conditions."],
  ],
  "Coding-Decoding": [
    ["Letter transformations", "Recognize shifts and relationships between letters."],
    ["Symbol substitution", "Interpret consistent mappings between symbols."],
    ["Encoding rules", "Apply a discovered rule to a new set of information."],
  ],
  "Direction Sense": [
    ["Route tracking", "Follow a sequence of turns and movements."],
    ["Relative position", "Compare locations using directional relationships."],
    ["Turn sequences", "Reason about orientation after a series of changes."],
  ],
  "Blood Relations": [
    ["Relationship mapping", "Connect family links into a consistent structure."],
    ["Family-tree reasoning", "Trace how two people are related."],
    ["Relative identification", "Use known relationships to infer another link."],
  ],
  "Alphabet Series": [
    ["Letter sequences", "Track how positions in the alphabet change."],
    ["Alphabet positions", "Use letter order to compare and calculate."],
    ["Pattern changes", "Recognize repeated or growing letter steps."],
  ],
  Syllogism: [
    ["Statement evaluation", "Separate stated facts from assumptions."],
    ["Set relationships", "Reason about how groups can overlap."],
    ["Valid conclusions", "Check whether a conclusion necessarily follows."],
  ],
  "Pattern Recognition": [
    ["Visual sequences", "Notice how shapes or elements change over time."],
    ["Repeating structures", "Identify cycles and recurring arrangements."],
    ["Pattern completion", "Use the established structure to complete a sequence."],
  ],
  "Seating Arrangement": [
    ["Ordering constraints", "Combine relative-position clues into an order."],
    ["Position tracking", "Determine where each person or object can be placed."],
    ["Arrangement validation", "Check whether an ordering satisfies all conditions."],
  ],
  Analogy: [
    ["Relationship matching", "Identify the connection shared by two items."],
    ["Functional links", "Compare items by their purpose or use."],
    ["Category comparisons", "Apply a relationship across different groups."],
  ],
  "Clock Problems": [
    ["Time intervals", "Reason about elapsed time and clock positions."],
    ["Hand positions", "Compare where the hands fall on a clock face."],
    ["Angular reasoning", "Relate clock positions to turns and angles."],
  ],
  "Calendar Problems": [
    ["Weekday cycles", "Use repeating seven-day cycles to reason about dates."],
    ["Date arithmetic", "Calculate how dates relate across a calendar."],
    ["Calendar patterns", "Recognize recurring relationships between days."],
  ],
  "Mathematical Logic": [
    ["Number properties", "Use properties of numbers to narrow possibilities."],
    ["Structured calculation", "Apply a sequence of defined arithmetic steps."],
    ["Numeric patterns", "Identify relationships that organize a number set."],
  ],
  Puzzle: [
    ["Constraint solving", "Combine conditions to narrow possible solutions."],
    ["Deduction chains", "Use one supported inference to derive the next."],
    ["Solution validation", "Check a candidate solution against every condition."],
  ],
};

function normalizeBookmarkIds(bookmarks) {
  if (!Array.isArray(bookmarks)) return [];
  const ids = bookmarks
    .map((bookmark) => {
      if (Number.isSafeInteger(bookmark)) return bookmark;
      if (typeof bookmark === "string" && /^\d+$/.test(bookmark)) {
        return Number(bookmark);
      }
      return null;
    })
    .filter((id) => Number.isSafeInteger(id) && id > 0);
  return [...new Set(ids)];
}

async function fetchBookmarkedQuestions(ids) {
  const batches = [];
  for (let index = 0; index < ids.length; index += BOOKMARKS_BATCH_SIZE) {
    batches.push(ids.slice(index, index + BOOKMARKS_BATCH_SIZE));
  }
  const responses = await Promise.all(
    batches.map((batch) =>
      apiRequest("/api/bookmarks", {
        method: "POST",
        body: JSON.stringify({ ids: batch }),
      }),
    ),
  );
  const recordsById = new Map(
    responses.flat().map((record) => [record.id, record]),
  );
  return ids.map((id) => recordsById.get(id)).filter(Boolean);
}

function quizLink(category) {
  return `/quiz?category=${encodeURIComponent(category)}`;
}

function CategoryCard({ category, index }) {
  return (
    <article className={`practice-card practice-card--tone-${index % 5}`}>
      <div className="practice-card__preview">
        <span className="practice-card__eyebrow">
          LOGIX <i /> TOPIC {String(index + 1).padStart(2, "0")}
        </span>
        <p className="practice-card__description">
          {descriptions[category.name] ||
            "Build reasoning skills with focused challenges in this topic."}
        </p>
        <Link
          className="practice-card__play"
          to={quizLink(category.name)}
          aria-label={`Start ${category.name} practice`}
        >
          <span />
        </Link>
        <span className="practice-card__time">
          {category.questionCount}{" "}
          {category.questionCount === 1 ? "challenge" : "challenges"}
        </span>
      </div>
      <div className="practice-card__body">
        <div className="practice-card__heading">
          <h2>{category.name}</h2>
        </div>
        <p>
          {category.questionCount} curated{" "}
          {category.questionCount === 1 ? "challenge" : "challenges"}
          <span aria-hidden="true"> · </span>
          {category.points} available points
        </p>
        <details className="practice-card__formats">
          <summary>Explore challenge formats</summary>
          <ul>
            {(challengeFormats[category.name] || [
              ["Reasoning challenges", "Build topic skills through focused reasoning activities."],
            ]).map(([name, detail]) => (
              <li key={name}>
                <strong>{name}</strong>
                <span>{detail}</span>
              </li>
            ))}
          </ul>
        </details>
        <Link className="practice-card__link" to={quizLink(category.name)}>
          Practice this topic <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  );
}

function Crux() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("recommended");
  const [view, setView] = useState("categories");
  const [bookmarkRecords, setBookmarkRecords] = useState([]);
  const [bookmarkLoading, setBookmarkLoading] = useState(false);
  const [bookmarkError, setBookmarkError] = useState("");
  const [bookmarkRetry, setBookmarkRetry] = useState(0);
  const { bookmarks } = useQuizPreferences();
  const bookmarkIds = useMemo(() => normalizeBookmarkIds(bookmarks), [bookmarks]);
  const bookmarkCount = bookmarkIds.length;

  const selectView = (nextView) => {
    if (view === nextView) return;
    if (nextView === "bookmarks") {
      setBookmarkError("");
      setBookmarkLoading(bookmarkCount > 0);
    }
    setView(nextView);
  };

  const retryBookmarks = () => {
    setBookmarkError("");
    setBookmarkLoading(true);
    setBookmarkRetry((attempt) => attempt + 1);
  };

  useEffect(() => {
    let cancelled = false;
    apiRequest("/api/categories")
      .then((data) => {
        if (!cancelled) setCategories(data);
      })
      .catch((requestError) => {
        if (!cancelled) setError(requestError.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (view !== "bookmarks" || !bookmarkIds.length) return undefined;
    let cancelled = false;
    fetchBookmarkedQuestions(bookmarkIds)
      .then((records) => {
        if (!cancelled) setBookmarkRecords(records);
      })
      .catch((requestError) => {
        if (!cancelled) setBookmarkError(requestError.message);
      })
      .finally(() => {
        if (!cancelled) setBookmarkLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [bookmarkIds, bookmarkRetry, view]);

  const matchingCategories = useMemo(() => {
    const query = search.trim().toLowerCase();
    return categories
      .filter(
        (category) =>
          `${category.name} ${descriptions[category.name] || ""}`
            .toLowerCase()
            .includes(query),
      )
      .sort((first, second) => {
        if (sort === "alphabetical") {
          return first.name.localeCompare(second.name);
        }
        if (sort === "points") return second.points - first.points;
        return categories.indexOf(first) - categories.indexOf(second);
      });
  }, [categories, search, sort]);

  return (
    <main className="practice-page">
      <div className="practice-shell">
        <header className="practice-heading">
          <div>
            <p className="practice-kicker">Think clearly. Get better every day.</p>
            <h1>Crux</h1>
            <p className="practice-subtitle">
              Explore reasoning topics and choose where you want to practice.
            </p>
          </div>
        </header>

        <nav className="practice-tabs" aria-label="Crux views">
          <button
            type="button"
            className={`practice-tab${view === "categories" ? " practice-tab--active" : ""}`}
            aria-pressed={view === "categories"}
            onClick={() => selectView("categories")}
          >
            Categories
          </button>
          <button
            type="button"
            className={`practice-tab${view === "bookmarks" ? " practice-tab--active" : ""}`}
            aria-label={`Bookmarks, ${bookmarkCount} saved`}
            aria-pressed={view === "bookmarks"}
            onClick={() => selectView("bookmarks")}
          >
            Bookmarks
            <span className="practice-tab__count" aria-hidden="true">
              {bookmarkCount}
            </span>
          </button>
        </nav>

        {view === "categories" ? (
          <>
            <section className="practice-filters" aria-label="Filter Crux topics">
              <label className="practice-field practice-field--search">
                <span>Search topics</span>
                <span className="practice-search">
                  <span className="practice-search__icon" aria-hidden="true" />
                  <input
                    type="search"
                    placeholder="Search reasoning topics"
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
                    <option value="points">Most practice points</option>
                  </select>
                  <i aria-hidden="true" />
                </span>
              </label>
            </section>
            {loading ? (
              <p className="practice-empty" role="status">
                Loading Crux topics…
              </p>
            ) : error ? (
              <section className="practice-empty" role="alert">
                <strong>Crux topics could not be loaded.</strong>
                <span>{error}</span>
                <button type="button" onClick={() => window.location.reload()}>
                  Try again
                </button>
              </section>
            ) : (
              <>
                <div className="practice-results">
                  <p aria-live="polite">
                    {matchingCategories.length
                      ? `Categories · ${matchingCategories.length} topics`
                      : "No topics match your search"}
                  </p>
                  <span>Expand a topic to explore its challenge formats.</span>
                </div>
                {matchingCategories.length ? (
                  <section className="practice-grid" aria-label="Crux categories">
                    {matchingCategories.map((category, index) => (
                      <CategoryCard
                        key={category.name}
                        category={category}
                        index={index}
                      />
                    ))}
                  </section>
                ) : (
                  <div className="practice-empty">
                    <strong>No topics found.</strong>
                    <span>Try another search.</span>
                  </div>
                )}
              </>
            )}
          </>
        ) : (
          <section
            className="practice-bookmarks"
            aria-label="Saved questions"
            aria-busy={bookmarkLoading}
          >
            <div className="practice-results">
              <p>Saved questions</p>
              <span>Review questions and explanations saved from practice.</span>
            </div>
            {bookmarkLoading ? (
              <p className="practice-empty" role="status">
                Loading saved questions…
              </p>
            ) : bookmarkError ? (
              <section className="practice-empty" role="alert">
                <strong>Saved questions could not be loaded.</strong>
                <span>{bookmarkError}</span>
                <button
                  type="button"
                  onClick={retryBookmarks}
                >
                  Try again
                </button>
              </section>
            ) : bookmarkCount > 0 && bookmarkRecords.length ? (
              <>
                {bookmarkRecords.length < bookmarkCount && (
                  <p className="practice-bookmarks__notice" role="status">
                    Some saved questions are no longer available.
                  </p>
                )}
                <div className="practice-bookmarks__list">
                  {bookmarkRecords.map((record, index) => (
                    <article
                      className={`practice-bookmark-card practice-card--tone-${index % 5}`}
                      key={record.id}
                    >
                      <div className="practice-bookmark-card__meta">
                        <span>{record.category}</span>
                        {record.points != null && <span>{record.points} pts</span>}
                      </div>
                      <h2>{record.question}</h2>
                      <section className="practice-bookmark-card__answer">
                        <h3>Answer</h3>
                        <p>{record.correctAnswer}</p>
                        <h3>Explanation</h3>
                        <p>{record.explanation}</p>
                      </section>
                    </article>
                  ))}
                </div>
              </>
            ) : (
              <div className="practice-empty">
                <strong>{bookmarkCount > 0 ? "No saved questions found." : "Nothing bookmarked yet."}</strong>
                <span>
                  {bookmarkCount > 0
                    ? "These saved items may no longer be in the question catalog."
                    : "Bookmark a question while practicing to keep it here."}
                </span>
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}

export default Crux;
