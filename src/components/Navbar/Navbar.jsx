import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { useQuizPreferences } from "../../context/QuizContext";
import "./Navbar.css";

function Navbar() {
  const [isOpen, setIsOpen] = useState(false);
  const { theme, toggleTheme } = useQuizPreferences();
  const closeMenu = () => setIsOpen(false);

  return (
    <header className="navbar">
      <Link className="navbar__brand" to="/" onClick={closeMenu}>
        LOGIX
        <span>●</span>
      </Link>

      <button
        className="navbar__menu"
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-expanded={isOpen}
        aria-label="Toggle navigation"
      >
        ☰
      </button>

      <nav
        className={
          isOpen ? "navbar__links navbar__links--open" : "navbar__links"
        }
      >
        <NavLink to="/" end onClick={closeMenu}>
          Home
        </NavLink>
        <NavLink to="/crux" onClick={closeMenu}>
          Crux
        </NavLink>
        <NavLink to="/quiz" onClick={closeMenu}>
          LogicDrills
        </NavLink>
        <NavLink to="/thinking-lab" onClick={closeMenu}>
          Logix Lab
        </NavLink>
        <NavLink to="/about" onClick={closeMenu}>
          About
        </NavLink>
        <NavLink to="/contact" onClick={closeMenu}>
          Contact
        </NavLink>
      </nav>

      <button
        type="button"
        className="navbar__theme"
        onClick={toggleTheme}
        aria-label="Toggle colour theme"
        title="Toggle theme"
      >
        {theme === "light" ? "☾" : "☀"}
      </button>

      <Link className="navbar__cta" to="/quiz" onClick={closeMenu}>
        Start quiz
      </Link>
    </header>
  );
}

export default Navbar;
