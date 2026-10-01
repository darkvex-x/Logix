import { Link } from "react-router-dom";
import "./Footer.css";
function Footer() { 
    return <footer className="footer">
        <Link className="footer__brand" to="/">
        LOGIX
        <span>●</span>
        </Link>
        <p>Train your logic. Build lasting confidence.</p>
        <div>
            <Link to="/about">About</Link>
            <Link to="/contact">Contact</Link>
            <a href="#faq">FAQ</a>
        </div>
        <small>
            © {new Date().getFullYear()} LOGIX. Built for better thinking.
        </small>
        </footer>; }
export default Footer;
