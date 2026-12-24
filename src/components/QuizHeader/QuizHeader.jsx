import "./QuizHeader.css";

function QuizHeader({
  currentQuestion,
  totalQuestions,
  answeredCount,
  score,
  elapsed,
}) {
  const progress = (currentQuestion / totalQuestions) * 100;

  return (
    <header className="quiz-header">
      <div className="quiz-header__intro">
        <div>
          <p className="quiz-header__eyebrow">LOGIX · Reasoning practice</p>
          <h1>Sharpen your thinking</h1>
        </div>
        <p className="quiz-header__supporting">
          Take it one question at a time. Your progress is saved as you go.
        </p>
      </div>
      <div className="quiz-header__stats" aria-label="Quiz progress">
        <span className="quiz-header__stat">
          <strong>
            {currentQuestion}
            <small>/{totalQuestions}</small>
          </strong>
          <span>Current question</span>
        </span>
        <span className="quiz-header__stat">
          <strong>
            {answeredCount}
            <small>/{totalQuestions}</small>
          </strong>
          <span>Checked</span>
        </span>
        <span className="quiz-header__stat">
          <strong>{score}</strong>
          <span>Points</span>
        </span>
        <span className="quiz-header__stat">
          <strong>{elapsed}</strong>
          <span>Time elapsed</span>
        </span>
      </div>
      <div
        className="quiz-header__progress"
        role="progressbar"
        aria-label="Question progress"
        aria-valuemin={1}
        aria-valuemax={totalQuestions}
        aria-valuenow={currentQuestion}
      >
        <span style={{ width: `${progress}%` }} />
      </div>
      <p className="quiz-header__progress-label">
        Question {currentQuestion} of {totalQuestions}
      </p>
    </header>
  );
}

export default QuizHeader;
