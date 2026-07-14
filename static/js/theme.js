/**
 * theme.js
 * ========
 * Light/dark theme handling, shared across every page.
 * Persists the user's choice in localStorage under "ai-notes-theme".
 */
(function () {
  const STORAGE_KEY = "ai-notes-theme";

  function applyTheme(theme) {
    const resolved = theme === "system"
      ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
      : theme;
    document.documentElement.setAttribute("data-theme", resolved);
  }

  window.setTheme = function (theme) {
    localStorage.setItem(STORAGE_KEY, theme);
    applyTheme(theme);
  };

  window.getTheme = function () {
    return localStorage.getItem(STORAGE_KEY) || "light";
  };

  window.toggleTheme = function () {
    const current = window.getTheme();
    const next = current === "dark" ? "light" : "dark";
    window.setTheme(next);
  };

  // Apply immediately on load.
  applyTheme(window.getTheme());

  document.addEventListener("DOMContentLoaded", function () {
    const btn = document.getElementById("themeToggleBtn");
    if (btn) btn.addEventListener("click", window.toggleTheme);
  });
})();
