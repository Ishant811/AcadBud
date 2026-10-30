import fs from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import postcss from "postcss";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(scriptDir, "..");
const projectDir = path.resolve(frontendDir, "..");
const cssDir = path.join(frontendDir, "src", "styles");
const entryFiles = [
  path.join(frontendDir, "src", "index.css"),
  path.join(cssDir, "app.css"),
  path.join(cssDir, "tokens.css"),
];
const reportFile = path.join(
  projectDir,
  "docs",
  "reports",
  "css-step1-audit.md",
);
const patchFile = path.join(
  projectDir,
  "docs",
  "reports",
  "css-step1-preview.patch",
);
const applyChanges = process.argv.includes("--apply");
const writePreview = process.argv.includes("--write-preview") || applyChanges;
const previewDir = path.join(frontendDir, ".css-step1-preview");

const cssFiles = new Map();
const orderedFiles = [];
const usedClasses = new Set();
const dynamicPrefixes = new Set();
const dynamicExpressions = [];
const candidates = [];
const duplicateRules = [];
const overriddenDeclarations = [];
const seenRules = new Map();
const seenDeclarations = new Map();

async function readCss(filePath) {
  if (!cssFiles.has(filePath)) {
    const source = await fs.readFile(filePath, "utf8");
    cssFiles.set(filePath, {
      source,
      root: postcss.parse(source, { from: filePath }),
    });
  }
  return cssFiles.get(filePath);
}

async function collectInImportOrder(filePath, activeImports = new Set()) {
  if (activeImports.has(filePath)) return;
  const nextActive = new Set(activeImports).add(filePath);
  const { root } = await readCss(filePath);
  for (const node of root.nodes) {
    if (node.type !== "atrule" || node.name.toLowerCase() !== "import")
      continue;
    const match = node.params.match(
      /^(?:url\()?\s*["']?([^"')\s]+)["']?\s*\)?/i,
    );
    if (!match || /^(https?:|data:|tailwindcss$)/i.test(match[1])) continue;
    const importedPath = path.resolve(path.dirname(filePath), match[1]);
    if (path.extname(importedPath) === ".css") {
      await collectInImportOrder(importedPath, nextActive);
    }
  }
  orderedFiles.push(filePath);
}

async function collectSourceText(directory) {
  const contents = [];
  async function visit(current) {
    for (const entry of await fs.readdir(current, { withFileTypes: true })) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (["node_modules", "dist", ".vite"].includes(entry.name)) continue;
        await visit(fullPath);
      } else if (/\.(jsx?|tsx?|html)$/.test(entry.name)) {
        contents.push(await fs.readFile(fullPath, "utf8"));
      }
    }
  }
  await visit(directory);
  return contents.join("\n");
}

function addStaticClassReferences(source) {
  // Tokenizing all source identifiers is intentionally broader than parsing
  // only className literals, so comments and dynamic class helpers can only
  // suppress a candidate (a false negative), never make one look unused.
  for (const token of source.matchAll(/[_a-zA-Z][\w-]*/g)) {
    usedClasses.add(token[0]);
  }

  // Inspect className template literals directly. Scanning every backtick in
  // concatenated source is unsafe: regex literals and test fixtures can contain
  // backticks as escaped characters and shift the template boundaries, causing
  // generated class families to be missed (or unrelated prefixes to be added).
  const classNameTemplatePattern = /className\s*=\s*\{\s*`([^`]*)`\s*\}/g;
  for (const match of source.matchAll(classNameTemplatePattern)) {
    const template = match[1];
    for (const chunk of template.split(/\$\{[^}]*\}/g)) {
      for (const prefix of chunk.matchAll(
        /(?:^|\s)([_a-zA-Z][\w-]*-)(?=$|\s)/g,
      )) {
        dynamicPrefixes.add(prefix[1]);
      }
    }
  }

  for (const match of source.matchAll(/className\s*=\s*\{([^}\n]+)\}/g)) {
    const expression = match[1].trim();
    if (
      !expression.startsWith('"') &&
      !expression.startsWith("'") &&
      !expression.startsWith("`")
    ) {
      dynamicExpressions.push(expression.replace(/\s+/g, " ").slice(0, 100));
    }
  }
}

function splitSelectorList(selector) {
  const result = [];
  let start = 0;
  let depth = 0;
  let quote = "";
  for (let index = 0; index < selector.length; index += 1) {
    const char = selector[index];
    if (quote) {
      if (char === quote && selector[index - 1] !== "\\") quote = "";
      continue;
    }
    if (char === '"' || char === "'") quote = char;
    else if (char === "(" || char === "[") depth += 1;
    else if (char === ")" || char === "]") depth -= 1;
    else if (char === "," && depth === 0) {
      result.push(selector.slice(start, index).trim());
      start = index + 1;
    }
  }
  result.push(selector.slice(start).trim());
  return result.filter(Boolean);
}

function classesInSelector(selector) {
  return [...selector.matchAll(/\.([_a-zA-Z][\w-]*)/g)].map(
    (match) => match[1],
  );
}

function dynamicPrefixFor(className) {
  return [...dynamicPrefixes].find((prefix) => className.startsWith(prefix));
}

function describeRule(node, filePath) {
  const rel = path.relative(projectDir, filePath).replaceAll(path.sep, "/");
  return {
    file: rel,
    line: node.source?.start?.line || 1,
    selector: node.selector,
  };
}

function getConditionalContext(node) {
  const context = [];
  for (
    let parent = node.parent;
    parent && parent.type !== "root";
    parent = parent.parent
  ) {
    if (parent.type === "atrule")
      context.push(`@${parent.name} ${parent.params}`.trim());
  }
  return context.reverse().join(" / ");
}

function analyzeFile(filePath) {
  const { root } = cssFiles.get(filePath);
  const rel = path.relative(projectDir, filePath).replaceAll(path.sep, "/");
  const perFileCandidates = [];
  root.walkRules((rule) => {
    if (
      !rule.selector ||
      rule.selector.includes("\\") ||
      rule.selector.includes("&")
    )
      return;
    const selectors = splitSelectorList(rule.selector);
    const ruleContext = getConditionalContext(rule);
    const unused = [];
    for (const selector of selectors) {
      const classes = classesInSelector(selector);
      if (
        !classes.length ||
        selector.includes(":root") ||
        selector.includes("#")
      )
        continue;
      const missing = classes.filter((name) => !usedClasses.has(name));
      if (missing.length !== classes.length) continue;
      const dynamic = missing
        .map((name) => ({ name, prefix: dynamicPrefixFor(name) }))
        .filter((item) => item.prefix);
      if (dynamic.length) continue;
      unused.push(selector);
      candidates.push({
        ...describeRule(rule, filePath),
        context: ruleContext,
        selector,
        classes,
      });
    }
    if (unused.length) {
      perFileCandidates.push({
        rule,
        selectors,
        unused,
        keep: selectors.filter((selector) => !unused.includes(selector)),
      });
    }
  });

  root.walkRules((rule) => {
    if (!rule.selector) return;
    const declarations = rule.nodes;
    if (
      !declarations?.length ||
      declarations.some((node) => node.type !== "decl")
    )
      return;
    if (rule.selector.includes("&")) return;
    const signature = JSON.stringify({
      selector: rule.selector.replace(/\s+/g, " ").trim(),
      context: getConditionalContext(rule),
      declarations: declarations.map(({ prop, value, important }) => [
        prop,
        value,
        important,
      ]),
    });
    const earlier = seenRules.get(signature);
    if (earlier) {
      const later = describeRule(rule, filePath);
      if (earlier.file !== later.file || earlier.line !== later.line) {
        duplicateRules.push({ first: earlier, later, signature });
      }
    } else {
      seenRules.set(signature, { ...describeRule(rule, filePath), signature });
    }

    const context = getConditionalContext(rule);
    for (const selector of splitSelectorList(rule.selector)) {
      if (selector.includes("&") || selector.includes("\\")) continue;
      for (const declaration of declarations) {
        const key = JSON.stringify({
          selector: selector.replace(/\s+/g, " ").trim(),
          context,
          property: declaration.prop.toLowerCase(),
        });
        const previous = seenDeclarations.get(key);
        const current = {
          ...describeRule(rule, filePath),
          selector,
          property: declaration.prop,
          important: declaration.important,
        };
        if (
          previous &&
          previous.line !== current.line &&
          (!previous.important || declaration.important)
        ) {
          overriddenDeclarations.push({ earlier: previous, later: current });
        }
        if (!previous || !previous.important || declaration.important) {
          seenDeclarations.set(key, current);
        }
      }
    }
  });

  return perFileCandidates;
}

function escapeTable(value) {
  return String(value).replaceAll("|", "\\|").replaceAll("\n", " ");
}

for (const entryFile of entryFiles) await collectInImportOrder(entryFile);
const sourceText = await collectSourceText(path.join(frontendDir, "src"));
addStaticClassReferences(sourceText);
const htmlPath = path.join(frontendDir, "index.html");
try {
  addStaticClassReferences(await fs.readFile(htmlPath, "utf8"));
} catch {}

const previewChanges = [];
for (const filePath of orderedFiles) {
  const changes = analyzeFile(filePath);
  if (changes.length) previewChanges.push({ filePath, changes });
}

const ruleCandidates = candidates.length;
const previewLines = [
  "# CSS Step 1 audit",
  "",
  `Generated ${new Date().toISOString()}. ${applyChanges ? "Safe cleanup candidates were applied to source CSS." : "Source CSS was not modified."}`,
  "",
  "## Method and limits",
  "",
  `- CSS is expanded from \`main.jsx\` stylesheet order (\`index.css\`, then \`App.jsx\` imports \`app.css\` and \`tokens.css\`), recursively following local \`@import\` order (${orderedFiles.length} imported file occurrences).`,
  `- Source references are collected conservatively from all identifiers in frontend JS/JSX and \`index.html\`, not only class literals. ${dynamicPrefixes.size} potential dynamic class prefixes and ${dynamicExpressions.length} non-literal \`className\` expressions were found; selectors depending on detected prefixes are excluded from unused candidates.`,
  "- Candidates contain only selectors with at least one class, no referenced class token, and no ID/root/nesting/escape syntax. This can still miss runtime-generated classes, server markup, or selectors injected by third-party code; verify each candidate before applying it.",
  "- Exact duplicate rules require the same selector, enclosing at-rules, and declarations in the same order. Only these full-block duplicates are eligible for cleanup. Same-property overrides are reported for review, not removed, because fallbacks and shorthand interactions can be intentional.",
  "",
  "## Commands",
  "",
  "- `npm run audit:css` writes this report without changing source CSS.",
  "- `npm run audit:css -- --write-preview` writes candidate CSS copies and a review patch.",
  "- `npm run audit:css -- --apply` applies the conservative unused-selector and exact-duplicate cleanup.",
  "",
  "## Summary",
  "",
  `- CSS file occurrences: ${orderedFiles.length}`,
  `- Candidate unused selectors: ${ruleCandidates}`,
  `- Exact duplicate rule occurrences: ${duplicateRules.length}`,
  `- Same-selector/same-property declarations superseded later in an identical conditional context: ${overriddenDeclarations.length}`,
  `- Dynamic expressions requiring manual review: ${dynamicExpressions.length}`,
  "",
  "## Candidate selectors",
  "",
];

if (!candidates.length)
  previewLines.push(
    "No candidate selectors met the conservative static criteria.",
    "",
  );
else {
  previewLines.push(
    "| File | Line | Import context | Selector |",
    "| --- | ---: | --- | --- |",
  );
  for (const candidate of candidates) {
    previewLines.push(
      `| \`${candidate.file}\` | ${candidate.line} | ${escapeTable(candidate.context || "global")} | \`${escapeTable(candidate.selector)}\` |`,
    );
  }
  previewLines.push("");
}

previewLines.push("## Dynamic class usage to review", "");
if (!dynamicExpressions.length)
  previewLines.push("No non-literal className expressions found.", "");
else {
  for (const expression of [...new Set(dynamicExpressions)]) {
    previewLines.push(`- \`${escapeTable(expression)}\``);
  }
  previewLines.push("");
}

previewLines.push("## Exact duplicate blocks", "");
if (!duplicateRules.length)
  previewLines.push("No exact duplicate blocks found.", "");
else {
  previewLines.push("| First definition | Later definition |", "| --- | --- |");
  for (const duplicate of duplicateRules) {
    previewLines.push(
      `| \`${duplicate.first.file}:${duplicate.first.line}\` | \`${duplicate.later.file}:${duplicate.later.line}\` |`,
    );
  }
  previewLines.push("");
}

previewLines.push("## Same-selector overridden declarations", "");
if (!overriddenDeclarations.length)
  previewLines.push("No candidates found.", "");
else {
  previewLines.push(
    "| Earlier declaration | Later declaration |",
    "| --- | --- |",
  );
  for (const item of overriddenDeclarations) {
    previewLines.push(
      `| \`${item.earlier.file}:${item.earlier.line}\` \`${escapeTable(item.earlier.selector)}\` · \`${item.earlier.property}${item.earlier.important ? " !important" : ""}\` | \`${item.later.file}:${item.later.line}\` \`${escapeTable(item.later.selector)}\` · \`${item.later.property}${item.later.important ? " !important" : ""}\` |`,
    );
  }
  previewLines.push("");
}

if (writePreview) {
  await fs.rm(previewDir, { recursive: true, force: true });
  for (const filePath of new Set(orderedFiles)) {
    const rel = path.relative(frontendDir, filePath);
    const targetPath = path.join(previewDir, rel);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.copyFile(filePath, targetPath);
  }
  const duplicateTargets = new Set(
    duplicateRules.map(
      ({ first }) => `${first.file}:${first.line}:${first.signature}`,
    ),
  );
  const removedDuplicates = [];
  const changedSources = [];
  const changesByFile = new Map(
    previewChanges.map(({ filePath, changes }) => [filePath, changes]),
  );
  const outputFiles = new Set(changesByFile.keys());
  for (const { first } of duplicateRules) {
    outputFiles.add(path.resolve(projectDir, first.file));
  }
  for (const filePath of outputFiles) {
    const changes = changesByFile.get(filePath) || [];
    const { root } = cssFiles.get(filePath);
    root.walkRules((rule) => {
      if (
        !rule.selector ||
        !rule.nodes?.length ||
        rule.nodes.some((node) => node.type !== "decl")
      )
        return;
      const signature = JSON.stringify({
        selector: rule.selector.replace(/\s+/g, " ").trim(),
        context: getConditionalContext(rule),
        declarations: rule.nodes.map(({ prop, value, important }) => [
          prop,
          value,
          important,
        ]),
      });
      const file = path
        .relative(projectDir, filePath)
        .replaceAll(path.sep, "/");
      const target = `${file}:${rule.source?.start?.line || 1}:${signature}`;
      if (!duplicateTargets.has(target)) return;
      removedDuplicates.push({
        file,
        line: rule.source?.start?.line || 1,
        selector: rule.selector,
      });
      rule.remove();
    });
    for (const { rule, keep } of changes) {
      if (!rule.parent) continue;
      if (keep.length) rule.selector = keep.join(", ");
      else rule.remove();
    }
    const rel = path.relative(frontendDir, filePath);
    const targetPath = path.join(previewDir, rel);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    const output = root.toString();
    await fs.writeFile(targetPath, output);
    changedSources.push({ filePath, output });
  }
  previewLines.push(
    `- Exact duplicate rules selected for removal in preview: ${removedDuplicates.length}`,
  );
  previewLines.push(
    "## Preview files",
    "",
    applyChanges
      ? `Changes applied to the source stylesheets. The candidate preview copies are saved under \`${path.relative(projectDir, previewDir).replaceAll(path.sep, "/")}\`.`
      : `Candidate CSS copies were written under \`${path.relative(projectDir, previewDir).replaceAll(path.sep, "/")}\`. Original stylesheets were not changed.`,
    "",
  );
  const diff = spawnSync(
    "git",
    [
      "diff",
      "--no-index",
      "--no-ext-diff",
      "--no-color",
      "--",
      "frontend/src/styles",
      "frontend/.css-step1-preview/src/styles",
    ],
    { cwd: projectDir, encoding: "utf8", maxBuffer: 20 * 1024 * 1024 },
  );
  if (!diff.error && diff.status <= 1) {
    const patchText = diff.stdout.replaceAll(
      "frontend/.css-step1-preview/src/styles/",
      "frontend/src/styles/",
    );
    await fs.writeFile(patchFile, patchText);
    previewLines.push(
      `Review patch: \`${path.relative(projectDir, patchFile).replaceAll(path.sep, "/")}\`.`,
      "",
    );
  } else if (diff.error?.code !== "ENOENT") {
    throw (
      diff.error ||
      new Error(`Could not produce review patch (git exit ${diff.status}).`)
    );
  }
  if (applyChanges) {
    for (const { filePath, output } of changedSources) {
      await fs.writeFile(filePath, output);
    }
  }
}

await fs.mkdir(path.dirname(reportFile), { recursive: true });
await fs.writeFile(reportFile, `${previewLines.join("\n")}\n`);
console.log(`CSS audit report: ${path.relative(projectDir, reportFile)}`);
console.log(`Unused selector candidates: ${ruleCandidates}`);
console.log(`Exact duplicate rule occurrences: ${duplicateRules.length}`);
console.log(`Imported CSS file occurrences: ${orderedFiles.length}`);
if (writePreview)
  console.log(`Preview copies: ${path.relative(projectDir, previewDir)}`);
if (applyChanges)
  console.log("Safe candidate cleanup applied to source stylesheets.");
