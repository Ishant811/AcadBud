import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const here = dirname(fileURLToPath(import.meta.url));
const shell = readFileSync(resolve(here, "../components/layout/FreshAppShell.jsx"), "utf8");

test("global search exposes page shortcuts and academic results through one keyboard-driven combobox", () => {
  assert.match(shell, /matchQuickNavigation\(search, groups\)/);
  assert.match(shell, /role="combobox"/);
  assert.match(shell, /aria-autocomplete="list"/);
  assert.match(shell, /aria-activedescendant=/);
  assert.match(shell, /id=\{optionsId\} role="listbox"/);
  assert.match(shell, /role="option"\s+tabIndex=\{-1\}/);
  assert.match(shell, /event\.key === "ArrowDown"/);
  assert.match(shell, /event\.key === "ArrowUp"/);
  assert.match(shell, /event\.key === "Enter"/);
  assert.match(shell, /if \(option\.kind === "page"\)/);
});

test("route changes move keyboard focus to the newly opened workspace heading", () => {
  assert.match(shell, /const heading = element\.querySelector\("h1"\)/);
  assert.match(shell, /heading\.focus\(\{ preventScroll: true \}\)/);
  assert.match(shell, /const reducedMotion = window\.matchMedia\?\.\("\(prefers-reduced-motion: reduce\)"\)\.matches/);
});
