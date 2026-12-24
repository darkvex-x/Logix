import { Outlet, useLocation } from "react-router-dom";
import Navbar from "../components/Navbar/Navbar";
import Footer from "../components/Footer/Footer";
import "./MainLayout.css";

function MainLayout() {
  const { pathname } = useLocation();
  const isHome = pathname === "/";

  return (
    <div className={`app-shell${isHome ? " app-shell--home" : ""}`}>
      <Navbar />
      <Outlet />
      {!isHome && <Footer />}
    </div>
  );
}

export default MainLayout;
