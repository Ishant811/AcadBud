/** Finish a modal dismissal before removing its DOM, with cancellation on reopen. */
export function animateDismissal(
  element,
  onFinish,
  {
    reducedMotion = (typeof document !== "undefined" && document.documentElement?.dataset.motionPreference === "reduced") || (typeof window !== "undefined" &&
      Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)),
  } = {},
) {
  if (reducedMotion || typeof element?.animate !== "function") {
    onFinish();
    return () => {};
  }
  let cancelled = false;
  const animation = element.animate(
    [
      { opacity: 1, transform: "translateY(0) scale(1)" },
      { opacity: 0, transform: "translateY(8px) scale(.985)" },
    ],
    { duration: 150, easing: "cubic-bezier(.4, 0, 1, 1)", fill: "forwards" },
  );
  animation.finished
    .then(() => {
      if (!cancelled) onFinish();
    })
    .catch(() => {});
  return () => {
    cancelled = true;
    animation.cancel();
  };
}
