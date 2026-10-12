import { useEffect, useRef, useState } from "react";

function readTheme() {
  try {
    return localStorage.getItem("acadbud_theme_v2") || "dark";
  } catch {
    return "dark";
  }
}

function readSidebarCollapsed() {
  try {
    const saved = localStorage.getItem("acadbud_sidebar_collapsed_v2");
    return saved === null ? true : saved === "true";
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
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor)
      themeColor.content = theme === "dark" ? "#0E1014" : "#F4F4EF";
    try {
      localStorage.setItem("acadbud_theme_v2", theme);
      localStorage.setItem("acadbud_theme", theme);
    } catch {
      /* Storage may be disabled. */
    }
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
      setMobileSearchOpen(true);
      searchInputRef.current?.focus();
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  useEffect(() => {
    if (mobileSearchOpen) searchInputRef.current?.focus();
  }, [mobileSearchOpen]);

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
