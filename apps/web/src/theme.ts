import { useEffect, useState } from "react";

type Theme = "light" | "dark";
const systemTheme = (): Theme => (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
const savedTheme = (): Theme | null => {
  try {
    const t = localStorage.getItem("stack-theme");
    return t === "light" || t === "dark" ? t : null;
  } catch {
    return null;
  }
};

/** Light or dark: the saved pick, else the system setting. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => savedTheme() ?? systemTheme());
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    try {
      localStorage.setItem("stack-theme", next);
    } catch {
      /* private mode: fine, it just won't be remembered */
    }
  };
  return { theme, toggle };
}

