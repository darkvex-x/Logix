import "./About.css";
function About() {
  return (
    <main className="content-page">
      <p className="eyebrow">Our purpose</p>
      <h1>Better reasoning starts with deliberate practice.</h1>
      <p className="content-page__lead">
        LOGIX is a focused reasoning platform built to make aptitude practice
        clear, encouraging, and genuinely useful.
      </p>
      <section>
        <h2>Why we built LOGIX</h2>
        <p>
          Logical reasoning is not a talent reserved for a few people. It is a
          skill: one you can develop by noticing patterns, testing assumptions,
          and learning from feedback. Our question sets and explanations are
          designed around that simple belief.
        </p>
      </section>
      <section className="principles">
        <article>
          <h3>Clarity over noise</h3>
          <p>
            Questions are purposeful, explanations are direct, and progress is
            easy to understand.
          </p>
        </article>
        <article>
          <h3>Progress over perfection</h3>
          <p>
            Wrong answers reveal the next thing to learn. Every attempt moves
            you forward.
          </p>
        </article>
        <article>
          <h3>Practice with purpose</h3>
          <p>
            From series to syllogisms, each category strengthens a practical
            reasoning skill.
          </p>
        </article>
      </section>

      <section id="faq" className="faq-section">
        <h2>FAQ</h2>
        <div className="principles">
          <article>
            <h3>Is this for beginners?</h3>
            <p>
              Yes. The platform starts with clear, approachable questions and
              ramps up with stronger reasoning challenges.
            </p>
          </article>
          <article>
            <h3>Can I practice by topic?</h3>
            <p>
              Absolutely. You can filter by category, difficulty, and search for
              specific kinds of questions.
            </p>
          </article>
          <article>
            <h3>Does my progress save?</h3>
            <p>
              Your best score and bookmarks are stored locally in the browser so
              you can pick up where you left off.
            </p>
          </article>
        </div>
      </section>
    </main>
  );
}
export default About;
