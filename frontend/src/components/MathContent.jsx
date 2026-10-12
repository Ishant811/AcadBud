import { useEffect, useRef } from "react";

let mathJaxLoadPromise;

function loadMathJax() {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (window.MathJax?.typesetPromise) return Promise.resolve(window.MathJax);
  if (mathJaxLoadPromise) return mathJaxLoadPromise;

  window.MathJax = {
    tex: {
      inlineMath: [
        ["\\(", "\\)"],
        ["$", "$"],
      ],
      displayMath: [
        ["\\[", "\\]"],
        ["$$", "$$"],
      ],
      processEscapes: true,
      tags: "ams",
    },
    options: {
      skipHtmlTags: ["script", "noscript", "style", "textarea", "pre", "code"],
    },
    startup: { typeset: false },
  };

  mathJaxLoadPromise = new Promise((resolve) => {
    let script = document.getElementById("acadbud-mathjax-script");
    const finish = () =>
      resolve(window.MathJax?.typesetPromise ? window.MathJax : null);
    if (!script) {
      script = document.createElement("script");
      script.id = "acadbud-mathjax-script";
      script.async = true;
      script.src = "https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-chtml.js";
      script.onload = finish;
      script.onerror = finish;
      document.head.appendChild(script);
    } else {
      script.addEventListener("load", finish, { once: true });
      script.addEventListener("error", finish, { once: true });
    }
  });
  return mathJaxLoadPromise;
}

/** Render trusted plain-text question content with MathJax. React still escapes the source text. */
export default function MathContent({
  children,
  as: Element = "span",
  className,
  ...props
}) {
  const elementRef = useRef(null);
  const source = String(children ?? "");

  useEffect(() => {
    let cancelled = false;
    const node = elementRef.current;
    if (!node || !/[\\$]/.test(source)) return undefined;

    loadMathJax()
      .then((mathJax) => {
        if (cancelled || !mathJax || !elementRef.current) return;
        try {
          mathJax.typesetClear?.([elementRef.current]);
          return mathJax.typesetPromise([elementRef.current]);
        } catch {
          // Preserve the original readable text if the renderer cannot parse a formula.
          return undefined;
        }
      })
      .catch(() => {
        // The raw LaTeX remains visible when the CDN is unavailable.
      });

    return () => {
      cancelled = true;
      if (window.MathJax?.typesetClear && node)
        window.MathJax.typesetClear([node]);
    };
  }, [source]);

  return (
    <Element ref={elementRef} className={className} {...props}>
      {source}
    </Element>
  );
}
