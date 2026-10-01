import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQuizPreferences } from "../../context/QuizContext";
import questions from "../../data/questions";
import Button from "../../components/Button/Button";
import { formatTime, getPerformance } from "../../utils/quiz";
import "./Result.css";

function Result(){
    const location=useLocation();
    const navigate=useNavigate();
    const {saveBestScore}=useQuizPreferences();
    const [review,setReview]=useState(false);
    const data=useMemo(()=>location.state?.questions?.length?location.state:{questions,answers:{},timeTaken:0},[location.state]);
    const stats=useMemo(()=>{
        const correct=data.questions.filter(q=>data.answers[q.id]===q.correctAnswer).length;
        const skipped=data.questions.filter(q=>!data.answers[q.id]).length;
        const totalPoints=data.questions.reduce((sum,q)=>sum+q.points,0);
        const points=data.questions.reduce((sum,q)=>sum+(data.answers[q.id]===q.correctAnswer?q.points:0),0);
        const percentage=Math.round((points/totalPoints)*100)||0;
        return{correct,skipped,wrong:data.questions.length-correct-skipped,points,percentage};},[data]);
        const performance=getPerformance(stats.percentage);useEffect(()=>saveBestScore(stats.percentage),[stats.percentage,saveBestScore]);
        return 
        <main className="result-page">
            <section className="result-card"><p className="eyebrow">Quiz complete</p>
        <div className="result-score">
            <strong>{stats.percentage}
                <small>%</small>
            </strong>
                <span>{performance.title}</span>
                </div>
                <h1>{performance.message}</h1>
                <div className="result-summary"><div>
                    <strong>{stats.correct}</strong>
                    <span>Correct</span>
        </div>
                <div>
                    <strong>{stats.wrong}</strong>
                    <span>Wrong</span>
                </div>
                <div>
                    <strong>{stats.skipped}</strong>
                    <span>Skipped</span>
                </div>
                <div>
                    <strong>{formatTime(data.timeTaken)}</strong>
                    <span>Time taken</span>
                </div>
                </div>
                <section className="performance-graph" aria-label="Performance graph">
                    <div className="performance-graph__label">
                        <span>Accuracy</span>
                        <strong>{stats.points} points</strong>
                    </div>
                    <div className="performance-graph__bar">
                        <span style={{width:`${stats.percentage}%`}} />
                    </div>
                    <div className="graph-legend">
                        <span className="correct-dot" /> Correct <span className="wrong-dot" /> Incorrect or skipped</div>
                </section>
                <div className="result-actions">
                    <Button onClick={()=>navigate("/quiz")}>Try again</Button>
                    <Button variant="secondary" onClick={()=>setReview(!review)}>{review?"Hide review":"Review answers"}</Button>
                    <Link to="/">
                       <Button variant="ghost">Go home</Button>
                       </Link>
                    </div>{review&&<div className="review-list">{data.questions.map((q,index)=>{
                        const answer=data.answers[q.id];
                        const correct=answer===q.correctAnswer;
                        return 
                        <article key={q.id}>
                            <span className={correct?"review-icon review-icon--correct":"review-icon"}>{correct?"✓":"!"}</span>
                            <div>
                                <small>Question {index+1} · {q.category}</small>
                                <h2>{q.question}</h2>
                                <p>Your answer: <b>{answer||"Skipped"}</b></p>{!correct&&
                                <p>Correct answer: <b>{q.correctAnswer}</b></p>}
                                <p className="review-explanation">{q.explanation}</p>
                            </div>
                        </article>
                    }
                    )
                    }
                                
                            </div>
                                }
                </section>
        </main>}
export default Result;
