import assert from "node:assert/strict";
import { act } from "react";
import MathContent from "../src/components/MathContent.jsx";

export async function checkMathSecurityInteractions(root) {
  const source = '<img src=x onerror=alert(1)> $\\href{javascript:alert(1)}{click}$';
  await act(async () => { root.render(<MathContent>{source}</MathContent>); });
  assert.equal(document.querySelector("#root").textContent, source);
  assert.equal(document.querySelector("#root img, #root a"), null);
  const script = document.getElementById("acadbud-mathjax-script");
  assert.equal(script.src, "https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-chtml.js");
  const policy = window.MathJax;
  assert.deepEqual(policy.loader.load, ["ui/safe"]);
  assert.deepEqual(policy.options.safeOptions.allow, {
    URLs: "none", classes: "none", cssIDs: "none", styles: "none",
  });
  assert.ok(policy.tex.packages["[-]"].includes("require"));
  assert.ok(policy.tex.packages["[-]"].includes("html"));
  assert.deepEqual(policy.tex.autoload.html, []);
  let typeset = 0;
  window.MathJax.typesetPromise = async (nodes) => {
    typeset += 1;
    assert.equal(nodes[0].textContent, source);
  };
  window.MathJax.typesetClear = () => {};
  await act(async () => { script.dispatchEvent(new window.Event("load")); });
  assert.equal(typeset, 1, "Bounded formulas still reach the renderer");
  const oversized = "$" + "x".repeat(50000) + "$";
  await act(async () => { root.render(<MathContent>{oversized}</MathContent>); });
  assert.equal(typeset, 1, "Oversized math stays readable without invoking the engine");
  assert.equal(document.querySelector("#root").textContent, oversized);
  // Subsequent interaction fixtures use a no-op renderer; no CDN/network runs.
  window.MathJax.typesetPromise = async () => {};
}
