import "./QuizHeader.css";

function QuizHeader({ currentQuestion, totalQuestions, score }) {
  const progress = (currentQuestion / totalQuestions) * 100;

  return (
    <header className="quiz-header">
      <div>
        <p className="quiz-header__eyebrow">Logical reasoning practice</p>
        <h1>Sharpen your thinking</h1>
      </div>
      <div className="quiz-header__stats" aria-label="Quiz progress">
        <span><strong>{currentQuestion}</strong> / {totalQuestions} questions</span>
        <span><strong>{score}</strong> points</span>
      </div>
      <div className="quiz-header__progress" aria-hidden="true"><span style={{ width: `${progress}%` }} /></div>
    </header>
  );
}

export default QuizHeader;
