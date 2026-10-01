import { useQuizPreferences } from "../../context/QuizContext";
import Button from "../Button/Button";
import "./QuestionCard.css";

function QuestionCard({ question, selectedOption, isSubmitted, onSelectOption, onSubmit }) { 
    const { bookmarks, toggleBookmark } = useQuizPreferences(); 
    const isCorrect = selectedOption === question.correctAnswer; 
    const state = (option) => !isSubmitted ? (option === selectedOption ? "is-selected" : "") : option === question.correctAnswer ? "is-correct" : option === selectedOption ? "is-incorrect" : ""; 
return <article className="question-card" aria-labelledby={`question-${question.id}`}>
    <div className="question-card__meta">
        <span className="question-card__tag">{question.category}</span>
        <span className={`question-card__difficulty question-card__difficulty--${question.difficulty.toLowerCase()}`}>{question.difficulty}</span>
        <button className="bookmark" type="button" onClick={() => toggleBookmark(question.id)} aria-label="Bookmark question" aria-pressed={bookmarks.includes(question.id)}>{bookmarks.includes(question.id) ? "★" : "☆"}</button>
    </div>
    <h2 id={`question-${question.id}`} className="question-card__title">{question.question}</h2>
    <div className="question-card__options" role="radiogroup" aria-label="Answer options">
        {question.options.map((option,index)=>
        <button key={option} type="button" className={`answer-option ${state(option)}`} onClick={() => onSelectOption(option)} disabled={isSubmitted} role="radio" aria-checked={selectedOption===option}>
            <span className="answer-option__label">
                {String.fromCharCode(65+index)}
            </span>
            <span>{option}</span>
        </button>
    )
    }
    </div>
    {!isSubmitted?
        <Button className="question-card__submit" type="button" onClick={onSubmit} disabled={!selectedOption}>
        Check answer
        </Button>:
       <section className={`answer-feedback ${isCorrect?"answer-feedback--correct":"answer-feedback--incorrect"}`} aria-live="polite">
          <h3>
            {isCorrect?"Correct — great reasoning!":"Not quite — keep going."}
          </h3>
          {!isCorrect&&
            <p>
              <strong>Correct answer:</strong> 
              {question.correctAnswer}
            </p>
          }
          <p>
            <strong>Why:</strong> 
            {question.explanation}
          </p>
            
       </section>
    }
</article>; 
}

export default QuestionCard;
