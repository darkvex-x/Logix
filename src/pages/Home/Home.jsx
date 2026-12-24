import { Link } from "react-router-dom";
import "./Home.css";

function Home() {
  return (
    <main className="home-page">
      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-orbit" aria-hidden="true">
          <span className="home-orbit__ring home-orbit__ring--outer" />
          <span className="home-orbit__ring home-orbit__ring--inner" />
          <span className="home-orbit__core" />
          <span className="home-orbit__spark home-orbit__spark--one" />
          <span className="home-orbit__spark home-orbit__spark--two" />
          <span className="home-orbit__spark home-orbit__spark--three" />
        </div>

        <p className="home-kicker">
          <span aria-hidden="true" />
          A clearer way to think
        </p>
        <h1 id="home-title">
          Make room
          <br />
          for <em>good thinking.</em>
        </h1>
        <p className="home-intro">
          Build your reasoning, one small session at a time. Explore ideas,
          notice patterns, and grow more confident at your own pace.
        </p>
        <div className="home-actions">
          <Link className="home-action home-action--primary" to="/questions">
            Browse questions <span aria-hidden="true">↗</span>
          </Link>
          <Link className="home-action home-action--secondary" to="/quiz">
            Start a quiz <span aria-hidden="true">→</span>
          </Link>
        </div>
        <p className="home-note">
          <span aria-hidden="true">✳</span>
          Short challenges. Steady progress.
        </p>
      </section>
    </main>
  );
}

export default Home;
