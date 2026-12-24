import { Link } from "react-router-dom";
import Button from "../../components/Button/Button";
import "../Auth/Auth.css";

function Signup() {
  return (
    <main className="auth-page">
      <section className="auth-card">
        <p className="eyebrow">Start learning</p>
        <h1>Create your LOGIX account.</h1>

        <form className="auth-form">
          <label>
            Full name
            <input type="text" placeholder="Your name" />
          </label>
          <label>
            Email
            <input type="email" placeholder="you@example.com" />
          </label>
          <label>
            Password
            <input type="password" placeholder="Create a password" />
          </label>
          <Button type="submit">Create account</Button>
        </form>

        <p className="auth-meta">
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </section>
    </main>
  );
}

export default Signup;
