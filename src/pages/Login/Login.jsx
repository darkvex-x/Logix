import { Link } from "react-router-dom";
import Button from "../../components/Button/Button";
import "../Auth/Auth.css";

function Login() {
  return (
    <main className="auth-page">
      <section className="auth-card">
        <p className="eyebrow">Welcome back</p>
        <h1>Log in to continue your streak.</h1>

        <form className="auth-form">
          <label>
            Email
            <input type="email" placeholder="you@example.com" />
          </label>
          <label>
            Password
            <input type="password" placeholder="Enter your password" />
          </label>
          <Button type="submit">Login</Button>
        </form>

        <p className="auth-meta">
          New here? <Link to="/signup">Create an account</Link>
        </p>
      </section>
    </main>
  );
}

export default Login;
