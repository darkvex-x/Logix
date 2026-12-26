import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Navbar from "../components/Navbar/Navbar";
import Footer from "../components/Footer/Footer";
import "./MainLayout.css";

function MainLayout() {
  const { pathname } = useLocation();
  const isHome = pathname === "/";

  useEffect(() => {
    const root = document.documentElement;
    let previousScrollPosition = window.scrollY;
    root.dataset.scrollDirection = "down";

    const updateScrollState = () => {
      const maxScroll = Math.max(0, root.scrollHeight - root.clientHeight);
      const scrollPosition = window.scrollY;
      if (scrollPosition !== previousScrollPosition) {
        root.dataset.scrollDirection =
          scrollPosition > previousScrollPosition ? "down" : "up";
        previousScrollPosition = scrollPosition;
      }

      const progress =
        maxScroll > 0 ? Math.min(1, Math.max(0, scrollPosition / maxScroll)) : 0;
      const robotTop = progress * Math.max(0, window.innerHeight - 20);
      root.style.setProperty("--scrollbar-robot-top", `${robotTop}px`);

      const nextState =
        maxScroll <= 1 || scrollPosition <= 1
          ? "top"
          : scrollPosition >= maxScroll - 1
            ? "bottom"
            : "scrolling";

      if (root.dataset.scrollState !== nextState) {
        root.dataset.scrollState = nextState;
      }
    };

    updateScrollState();
    window.addEventListener("scroll", updateScrollState, { passive: true });
    window.addEventListener("resize", updateScrollState);
    return () => {
      window.removeEventListener("scroll", updateScrollState);
      window.removeEventListener("resize", updateScrollState);
      delete root.dataset.scrollState;
      delete root.dataset.scrollDirection;
      root.style.removeProperty("--scrollbar-robot-top");
    };
  }, []);

  return (
    <div className={`app-shell${isHome ? " app-shell--home" : ""}`}>
      <Navbar />
      <Outlet />
      {!isHome && <Footer />}
      <div className="scrollbar-robot" aria-hidden="true" />
    </div>
  );
}

export default MainLayout;
