import { useEffect, useRef } from "react";
import { TURNSTILE_REQUIRED, TURNSTILE_SITE_KEY } from "@/lib/auth/config.js";

const SCRIPT_ID = "acadbud-turnstile-script";
const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/** Reusable Cloudflare Turnstile widget; token verification always happens server-side. */
export function TurnstileWidget({ action, onToken, siteKey = TURNSTILE_SITE_KEY, required = TURNSTILE_REQUIRED, resetKey = 0 }) {
  const containerRef = useRef(null);
  const widgetIdRef = useRef(null);
  const onTokenRef = useRef(onToken);

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!siteKey || typeof window === "undefined") return undefined;
    let disposed = false;
    let script = document.getElementById(SCRIPT_ID);
    const renderWidget = () => {
      if (disposed || !containerRef.current || !window.turnstile || widgetIdRef.current !== null) return;
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        action,
        callback: (token) => onTokenRef.current?.(token),
        "expired-callback": () => onTokenRef.current?.(""),
        "error-callback": () => onTokenRef.current?.(""),
      });
    };

    if (window.turnstile) renderWidget();
    else {
      if (!script) {
        script = document.createElement("script");
        script.id = SCRIPT_ID;
        script.src = SCRIPT_URL;
        script.async = true;
        script.defer = true;
      }
      script.addEventListener("load", renderWidget);
      script.addEventListener("error", () => onTokenRef.current?.(""), { once: true });
      if (!script.isConnected) document.head.appendChild(script);
    }

    return () => {
      disposed = true;
      if (script) script.removeEventListener("load", renderWidget);
      if (widgetIdRef.current !== null && window.turnstile) {
        try { window.turnstile.remove(widgetIdRef.current); } catch { /* best-effort widget cleanup */ }
      }
      widgetIdRef.current = null;
    };
  }, [action, siteKey, resetKey]);

  if (!siteKey) {
    return required ? <p className="form-hint" role="alert">Bot protection is required but VITE_TURNSTILE_SITE_KEY is not configured.</p> : null;
  }
  return <div className="turnstile-widget" aria-label="Bot protection"><div ref={containerRef} />{required ? <p className="form-hint">Complete the bot check before continuing.</p> : null}</div>;
}
