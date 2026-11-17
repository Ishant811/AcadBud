import assert from "node:assert/strict";
import test from "node:test";
import { animateDismissal } from "./interfaceMotion.js";

test("dismissal removes content only after its animation finishes", async () => {
  let finishAnimation;
  let closed = 0;
  const element = {
    animate: () => ({
      finished: new Promise((resolve) => {
        finishAnimation = resolve;
      }),
      cancel() {},
    }),
  };
  animateDismissal(
    element,
    () => {
      closed++;
    },
    { reducedMotion: false },
  );
  assert.equal(closed, 0);
  finishAnimation();
  await Promise.resolve();
  assert.equal(closed, 1);
});

test("reopening cancels a pending dismissal without closing the active dialog", async () => {
  let finishAnimation;
  let closed = 0;
  let cancelled = 0;
  const element = {
    animate: () => ({
      finished: new Promise((resolve) => {
        finishAnimation = resolve;
      }),
      cancel() {
        cancelled++;
      },
    }),
  };
  const cancel = animateDismissal(
    element,
    () => {
      closed++;
    },
    { reducedMotion: false },
  );
  cancel();
  finishAnimation();
  await Promise.resolve();
  assert.equal(cancelled, 1);
  assert.equal(closed, 0);
});

test("reduced motion and browsers without Web Animations dismiss immediately", () => {
  let closed = 0;
  const element = {
    animate() {
      throw new Error("Reduced motion must skip animation");
    },
  };
  animateDismissal(
    element,
    () => {
      closed++;
    },
    { reducedMotion: true },
  );
  animateDismissal(
    {},
    () => {
      closed++;
    },
    { reducedMotion: false },
  );
  assert.equal(closed, 2);
});
