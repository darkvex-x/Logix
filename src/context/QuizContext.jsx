/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useMemo, useState } from "react";

const QuizContext = createContext(null);
const initialPreferences = { theme: "light", bookmarks: [], bestScore: 0 };

export function QuizProvider({ children }) {
  const [preferences, setPreferences] = useState(() => ({
    ...initialPreferences,
    ...JSON.parse(localStorage.getItem("logix-preferences") || "{}"),
  }));

  useEffect(() => {
    document.documentElement.dataset.theme = preferences.theme;
    localStorage.setItem("logix-preferences", JSON.stringify(preferences));
  }, [preferences]);

  const value = useMemo(
    () => ({
      ...preferences,
      toggleTheme: () =>
        setPreferences((current) => ({
          ...current,
          theme: current.theme === "light" ? "dark" : "light",
        })),
      toggleBookmark: (id) =>
        setPreferences((current) => ({
          ...current,
          bookmarks: current.bookmarks.includes(id)
            ? current.bookmarks.filter((item) => item !== id)
            : [...current.bookmarks, id],
        })),
      saveBestScore: (score) =>
        setPreferences((current) => ({
          ...current,
          bestScore: Math.max(current.bestScore, score),
        })),
    }),
    [preferences],
  );

  return <QuizContext.Provider value={value}>{children}</QuizContext.Provider>;
}

export function useQuizPreferences() {
  const context = useContext(QuizContext);
  if (!context)
    throw new Error("useQuizPreferences must be used inside QuizProvider");
  return context;
}
