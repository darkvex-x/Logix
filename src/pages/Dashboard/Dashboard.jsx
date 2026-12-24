import { Link } from "react-router-dom";
import Button from "../../components/Button/Button";
import "./Dashboard.css";

function Dashboard() {
  return (
    <main className="dashboard-page">
      <section className="dashboard-header">
        <div>
          <p className="eyebrow">Your dashboard</p>
          <h1>Progress that keeps building.</h1>
        </div>
        <Link to="/quiz">
          <Button>Practice now</Button>
        </Link>
      </section>

      <section className="stats-grid">
        <article className="stat-card accent">
          <span>Best score</span>
          <strong>92%</strong>
          <small>Last session</small>
        </article>
        <article className="stat-card">
          <span>Streak</span>
          <strong>7 days</strong>
          <small>Consistent learning</small>
        </article>
        <article className="stat-card">
          <span>Questions solved</span>
          <strong>148</strong>
          <small>Across all categories</small>
        </article>
        <article className="stat-card">
          <span>Focus area</span>
          <strong>Logic</strong>
          <small>Strongest progress</small>
        </article>
      </section>

      <section className="dashboard-panel">
        <h2>Recent activity</h2>
        <ul>
          <li>Number Series • 8 questions • 80% accuracy</li>
          <li>Logical Reasoning • 6 questions • 83% accuracy</li>
          <li>Blood Relations • 5 questions • 90% accuracy</li>
        </ul>
      </section>
    </main>
  );
}

export default Dashboard;
