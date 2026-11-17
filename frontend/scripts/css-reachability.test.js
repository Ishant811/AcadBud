import assert from "node:assert/strict";
import test from "node:test";
import { selectorCanBeRetired, sourceClassReferences } from "./css-reachability.mjs";

test("selector retirement retains live classes, generated families and global state rules", () => {
  const references = sourceClassReferences(['className={`tag-${tone} live-panel`}', 'node.classList.add("is-open")']);
  for (const selector of [".live-panel", ".tag-urgent", ".is-open", ":not(.retired)", "[data-mode] .retired", ".retired:hover", "#root .retired"]) {
    assert.equal(selectorCanBeRetired(selector, references), false, selector);
  }
  assert.equal(selectorCanBeRetired(".retired-panel > .retired-icon", references), true);
});

test("selectors combining live and retired classes are retained conservatively", () => {
  const references = sourceClassReferences(['className="active-panel"']);
  assert.equal(selectorCanBeRetired(".active-panel .retired-icon", references), false);
  assert.equal(selectorCanBeRetired("body", references), false);
  assert.equal(selectorCanBeRetired(".active-panel-expanded", references), false);
});
