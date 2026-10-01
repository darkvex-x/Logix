import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { useQuizPreferences } from "../../context/QuizContext";
import "./Navbar.css";

function Navbar() {
  const [isOpen, setIsOpen] = useState(false);
  const { theme, toggleTheme } = useQuizPreferences();
  const closeMenu = () => setIsOpen(false);
  return <header className="navbar">
      <Link className="navbar__brand" to="/" onClick={closeMenu}>
      LOGIX
      <span>●</span>
      </Link>
      <button className="navbar__menu" type="button" onClick={() => setIsOpen((open) => !open)} aria-expanded={isOpen} aria-label="Toggle navigation">☰</button>
    <nav className={isOpen ? "navbar__links navbar__links--open" : "navbar__links"}>
      <NavLink to="/" end onClick={closeMenu}>Home</NavLink>
      <NavLink to="/quiz" onClick={closeMenu}>Practice</NavLink>
      <NavLink to="/about" onClick={closeMenu}>About</NavLink>
      <NavLink to="/contact" onClick={closeMenu}>Contact</NavLink>
      <button type="button" className="navbar__theme" onClick={toggleTheme} aria-label="Toggle colour theme">{theme === "light" ? "◐" : "☀"}</button>
      <Link className="navbar__cta" to="/quiz" onClick={closeMenu}>Start quiz</Link>
    </nav>
  </header>;
}

export default Navbar;
