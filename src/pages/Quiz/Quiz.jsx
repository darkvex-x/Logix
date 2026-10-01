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
  const navigate=useNavigate(); 
  const location=useLocation(); 
  const query=new URLSearchParams(location.search); 
  const initialCategory=query.get("category")||"All";
  const [category,setCategory]=useState(initialCategory); 
  const [difficulty,setDifficulty]=useState("All"); 
  const [random,setRandom]=useState(false); 
  const [activeQuestions,setActiveQuestions]=useState([]); 
  const [index,setIndex]=useState(0); 
  const [answers,setAnswers]=useState({}); 
  const [submitted,setSubmitted]=useState({}); 
  const [elapsed,setElapsed]=useState(0); 
  const [showRestart,setShowRestart]=useState(false); 
  const [toast,setToast]=useState("");
  const filtered=useMemo(()=>questions.filter(q=>(category==="All"||q.category===category)&&(difficulty==="All"||q.difficulty===difficulty)),[category,difficulty]);

  useEffect(()=>{ const source=random?shuffle(filtered):filtered; setActiveQuestions(source); setIndex(0); setAnswers({}); setSubmitted({}); setElapsed(0); },[filtered,random]);
  useEffect(()=>{ const id=setInterval(()=>setElapsed(seconds=>seconds+1),1000); return()=>clearInterval(id); },[]);
  useEffect(()=>{ const saved=JSON.parse(localStorage.getItem("logix-active-quiz")||"null"); if(saved&&saved.ids?.length){ setToast("A previous quiz was found. Start a new quiz to reset it."); } },[]);
  useEffect(()=>{ localStorage.setItem("logix-active-quiz",JSON.stringify({ids:activeQuestions.map(q=>q.id),answers,submitted,elapsed})); },[activeQuestions,answers,submitted,elapsed]);

  const question=activeQuestions[index]; 
  const score=useMemo(()=>activeQuestions.reduce((total,q)=>total+(answers[q.id]===q.correctAnswer?q.points:0),0),[activeQuestions,answers]);
  const submit=()=>setSubmitted(current=>({...current,[question.id]:true})); 
  const select=(option)=>setAnswers(current=>({...current,[question.id]:option})); 
  const skip=()=>{setSubmitted(current=>({...current,[question.id]:true}));setAnswers(current=>({...current,[question.id]:""}));setToast("Question skipped — you can review it later.");};
  const finish=()=>{ localStorage.removeItem("logix-active-quiz"); navigate("/result",{state:{questions:activeQuestions,answers,timeTaken:elapsed}}); };
  const reset=()=>{setAnswers({});setSubmitted({});setIndex(0);setElapsed(0);setShowRestart(false);};
  return <main className="quiz-page">
    <div className="quiz-page__content">
      <div className="quiz-controls">
        <label>
          Category
          <select value={category} onChange={e=>setCategory(e.target.value)}>
          <option>All</option>
          {[...new Set(questions.map(q=>q.category))].map(item=>
          <option key={item}>{item}</option>)}
          </select>
          </label>
          <label>
            Difficulty
            <select value={difficulty} onChange={e=>setDifficulty(e.target.value)}>
              <option>All</option>
              <option>Easy</option>
              <option>Medium</option>
              <option>Hard</option>
            </select>
              </label>
              <label className="random-toggle">
                <input type="checkbox" checked={random} onChange={e=>setRandom(e.target.checked)}/> 
                Random order
            </label>
            </div>{question?<><QuizHeader currentQuestion={index+1} totalQuestions={activeQuestions.length} score={score} />
            <p className="quiz-timer">◷ {formatTime(elapsed)} 
              <span>{Object.keys(submitted).length}/{activeQuestions.length} checked</span>
            </p>
            <QuestionCard question={question} selectedOption={answers[question.id]||""} isSubmitted={Boolean(submitted[question.id])} onSelectOption={select} onSubmit={submit}/>
            <div className="quiz-page__navigation">
              <Button variant="secondary" type="button" onClick={()=>setIndex(i=>i-1)} disabled={index===0}>
                ← Previous
              </Button>
              <div>
                {!submitted[question.id]&&<Button variant="ghost" type="button" onClick={skip}>
                  Skip
                  </Button>
                }
                  <Button variant="danger" type="button" onClick={()=>setShowRestart(true)}>
                    Restart
                  </Button>
              </div>
                {submitted[question.id]&&<Button type="button" onClick={()=>index===activeQuestions.length-1?finish():setIndex(i=>i+1)}>{index===activeQuestions.length-1?"Finish quiz":"Next →"}
                  </Button>}
              </div></>:<section className="empty-state">
                <h1>No matching questions</h1>
              <p>Try a different category or difficulty.</p>
              <Button onClick={()=>{setCategory("All");setDifficulty("All");}}>
                Clear filters</Button>
                </section>}
                </div><Modal isOpen={showRestart} title="Restart this quiz?" onClose={()=>setShowRestart(false)}>
                  <p>Your current answers will be cleared.</p>
                <div className="modal-actions">
                  <Button variant="secondary" onClick={()=>setShowRestart(false)}>
                    Keep going
                  </Button>
                  <Button variant="danger" onClick={reset}>
                    Restart quiz
                  </Button>
                  </div>
                  </Modal>
                  <Toast message={toast}/>
                  </main>;
}

export default Quiz;
