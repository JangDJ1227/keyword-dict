import { useState } from "react";

// 화면 색 설정만 저장한다(인증 정보 아님).
const THEME_KEY = "kd-theme";
export type ThemeMode = "light" | "dark";

export function readStoredTheme(): ThemeMode {
  try {
    return window.localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export const applyThemeClass = (mode: ThemeMode) => document.documentElement.classList.toggle("dark", mode === "dark");

export function useTheme() {
  const [theme, setTheme] = useState<ThemeMode>(readStoredTheme);
  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    try {
      window.localStorage.setItem(THEME_KEY, next);
    } catch {
      // 저장이 막혀도 이번 화면에는 적용한다
    }
    applyThemeClass(next);
    setTheme(next);
  };
  return { theme, toggleTheme };
}
