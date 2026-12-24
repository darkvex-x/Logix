import { useQuizPreferences } from "../../context/QuizContext";
import Button from "../Button/Button";
import "./QuestionCard.css";

function QuestionCard({
  question,
  questionNumber,
  selectedOption,
  feedback,
  isSubmitting,
  onSelectOption,
  onSubmit,
}) {
  const { bookmarks, toggleBookmark } = useQuizPreferences();
  const isSubmitted = Boolean(feedback);
  const isCorrect = Boolean(feedback?.isCorrect);
  const isSkipped = Boolean(feedback?.skipped);
  const optionState = (option) => {
    if (!isSubmitted) return option === selectedOption ? "is-selected" : "";
    if (option === feedback.correctAnswer) return "is-correct";
    return option === selectedOption ? "is-incorrect" : "";
  };

  return (
    <article
      className="question-card"
      aria-labelledby={`question-${question.id}`}
    >
      <div className="question-card__meta">
        <span className="question-card__number">Question {questionNumber}</span>
        <span className="question-card__tag">{question.category}</span>
        <span
          className={`question-card__difficulty question-card__difficulty--${question.difficulty.toLowerCase()}`}
        >
          {question.difficulty}
        </span>
        <span className="question-card__points">{question.points} pts</span>
        <button
          className="bookmark"
          type="button"
          onClick={() => toggleBookmark(question.id)}
          aria-label={
            bookmarks.includes(question.id)
              ? "Remove bookmark"
              : "Bookmark question"
          }
          aria-pressed={bookmarks.includes(question.id)}
        >
          {bookmarks.includes(question.id) ? "★" : "☆"}
        </button>
      </div>
      <h2 id={`question-${question.id}`} className="question-card__title">
        {question.question}
      </h2>
      <div
        className="question-card__options"
        role="group"
        aria-label="Answer options"
      >
        {question.options.map((option, index) => (
          <button
            key={option}
            type="button"
            className={`answer-option ${optionState(option)}`}
            onClick={() => onSelectOption(option)}
            disabled={isSubmitted}
            aria-pressed={selectedOption === option}
          >
            <span className="answer-option__label">
              {String.fromCharCode(65 + index)}
            </span>
            <span>{option}</span>
          </button>
        ))}
      </div>
      {!isSubmitted ? (
        <Button
          className="question-card__submit"
          type="button"
          onClick={onSubmit}
          disabled={!selectedOption || isSubmitting}
        >
          {isSubmitting ? "Checking…" : "Check answer"}
        </Button>
      ) : (
        <section
          className={`answer-feedback ${isSkipped ? "answer-feedback--skipped" : isCorrect ? "answer-feedback--correct" : "answer-feedback--incorrect"}`}
          aria-live="polite"
        >
          <h3>
            {isSkipped
              ? "Skipped for now"
              : isCorrect
                ? "Correct — great reasoning!"
                : "Not quite — keep going."}
          </h3>
          {!isCorrect && !isSkipped && (
            <p>
              <strong>Correct answer:</strong> {feedback.correctAnswer}
            </p>
          )}
          {feedback.explanation && (
            <p>
              <strong>Why:</strong> {feedback.explanation}
            </p>
          )}
        </section>
      )}
    </article>
  );
}

export default QuestionCard;
