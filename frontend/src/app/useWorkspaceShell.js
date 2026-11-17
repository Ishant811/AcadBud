import { useEffect, useRef, useState } from "react";

const DISPLAY_MODES = new Set(["system", "light", "dark"]);
function readTheme() {
  try {
    const saved =
      localStorage.getItem("acadbud_theme_v2") ||
      localStorage.getItem("acadbud_theme") ||
      "system";
    return DISPLAY_MODES.has(saved) ? saved : "system";
  } catch {
    return "system";
  }
}

function readSidebarCollapsed() {
  try {
    const saved = localStorage.getItem("acadbud_sidebar_collapsed_v2");
    // A first-time user should meet the full navigation. They can collapse it
    // deliberately; saved preferences remain respected on later visits.
    return saved === null ? false : saved === "true";
  } catch {
    return true;
  }
}

/** Owns persisted appearance preferences and responsive shell interactions. */
export function useWorkspaceShell() {
  const [theme, setTheme] = useState(readTheme);
  const [sidebarCollapsed, setSidebarCollapsed] =
    useState(readSidebarCollapsed);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const searchInputRef = useRef(null);
  const mobileDrawerRef = useRef(null);
  const previousDrawerFocusRef = useRef(null);

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = () => {
      const resolved =
        theme === "system" ? (media.matches ? "dark" : "light") : theme;
      root.dataset.theme = resolved;
      root.dataset.themePreference = theme;
      root.removeAttribute("data-palette");
      root.style.colorScheme = resolved;
      const themeColor = document.querySelector('meta[name="theme-color"]');
      if (themeColor) {
        const background = window
          .getComputedStyle(root)
          .getPropertyValue("--bg")
          .trim();
        themeColor.content =
          background || (resolved === "dark" ? "#10151f" : "#f1f3f6");
      }
    };
    applyTheme();
    if (theme === "system") media.addEventListener?.("change", applyTheme);
    try {
      localStorage.setItem("acadbud_theme_v2", theme);
      localStorage.setItem("acadbud_theme", theme);
      localStorage.removeItem("acadbud_palette_v1");
    } catch {
      /* Storage may be disabled. */
    }
    return () => media.removeEventListener?.("change", applyTheme);
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(
        "acadbud_sidebar_collapsed_v2",
        String(sidebarCollapsed),
      );
    } catch {
      /* Optional preference. */
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    if (!mobileDrawerOpen) return undefined;
    previousDrawerFocusRef.current = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    mobileDrawerRef.current?.querySelector("button, a")?.focus();
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileDrawerOpen(false);
        return;
      }
      if (event.key !== "Tab" || !mobileDrawerRef.current) return;
      const focusable = [
        ...mobileDrawerRef.current.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ];
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      if (previousDrawerFocusRef.current instanceof HTMLElement)
        previousDrawerFocusRef.current.focus();
    };
  }, [mobileDrawerOpen]);

  useEffect(() => {
    const onShortcut = (event) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey)
        return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
      )
        return;
      event.preventDefault();
      if (window.matchMedia("(max-width: 760px)").matches) {
        setMobileSearchOpen(true);
      } else {
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  // The active shell owns the mobile search input and focuses that visible control.
  // This hook keeps the desktop shortcut target only; do not focus a hidden desktop field on mobile.

  useEffect(() => {
    if (!mobileSearchOpen) return undefined;
    const onEscape = (event) => {
      if (event.key === "Escape") setMobileSearchOpen(false);
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [mobileSearchOpen]);

  return {
    mobileDrawerOpen,
    mobileDrawerRef,
    mobileSearchOpen,
    searchInputRef,
    setMobileDrawerOpen,
    setMobileSearchOpen,
    setSidebarCollapsed,
    setTheme,
    sidebarCollapsed,
    theme,
  };
}
