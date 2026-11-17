import fs from "node:fs";
import path from "node:path";
import postcss from "postcss";

export function inspectArchitecture({ sourceFiles, modules, edges, dependencies }) {
  const loaded = new Set(modules);
  const orphaned = sourceFiles.filter((file) => !loaded.has(file)).sort();
  const unusedDependencies = dependencies.filter((name) => !modules.some((file) => file.includes(`/node_modules/${name}/`))).sort();
  const cycles = [];
  const visited = new Set();
  const visiting = new Set();
  function visit(file, stack) {
    if (visiting.has(file)) { cycles.push([...stack.slice(stack.indexOf(file)), file]); return; }
    if (visited.has(file)) return;
    visiting.add(file);
    for (const dependency of edges[file] || []) visit(dependency, [...stack, file]);
    visiting.delete(file);
    visited.add(file);
  }
  for (const file of Object.keys(edges)) visit(file, []);
  return { orphaned, unusedDependencies, cycles };
}

function files(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? files(file) : [file];
  });
}

/** Use the bundler's resolved graph, including lazy imports and CSS imports. */
export function architectureGuard({ onInventory } = {}) {
  let root;
  return {
    name: "acadbud-architecture-guard",
    apply: "build",
    configResolved(config) { root = config.root; },
    generateBundle() {
      if (fs.existsSync(path.resolve(root, "..", "redesign"))) {
        this.error("The retired redesign directory must be removed; frontend is the sole application entry.");
      }
      const normalizedRoot = root.replaceAll("\\", "/");
      const sourceRoot = `${normalizedRoot}/src/`;
      const clean = (id) => id.split("?")[0].replaceAll("\\", "/");
      const ids = [...this.getModuleIds()];
      const modules = [...new Set(ids.map(clean))];
      const sourceFiles = files(path.join(root, "src")).filter((file) => !file.endsWith(".test.js")).map((file) => file.replaceAll("\\", "/"));
      const edges = {};
      for (const id of ids) {
        const file = clean(id);
        if (!file.startsWith(sourceRoot)) continue;
        const info = this.getModuleInfo(id);
        edges[file] = [...new Set([...(edges[file] || []), ...(info?.importedIds || []), ...(info?.dynamicallyImportedIds || [])].map(clean).filter((dependency) => dependency.startsWith(sourceRoot)))];
      }
      // Vite/PostCSS inline stylesheet imports before module graph creation.
      // Follow those imports from actual loaded CSS roots, not from watched files.
      const styles = new Set();
      function visitStyle(file) {
        if (styles.has(file)) return;
        styles.add(file);
        const imports = [];
        postcss.parse(fs.readFileSync(file, "utf8")).walkAtRules("import", (rule) => {
          const specifier = rule.params.match(/^(?:url\(\s*)?["']([^"']+)["']/)?.[1];
          if (!specifier?.startsWith(".")) return;
          const dependency = path.resolve(path.dirname(file), specifier).replaceAll("\\", "/");
          if (!dependency.startsWith(sourceRoot)) return;
          imports.push(dependency);
          if (!modules.includes(dependency)) modules.push(dependency);
          visitStyle(dependency);
        });
        edges[file] = [...new Set([...(edges[file] || []), ...imports])];
      }
      for (const file of [...modules]) if (file.startsWith(sourceRoot) && file.endsWith(".css")) visitStyle(file);
      const dependencies = Object.keys(JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).dependencies || {});
      const result = inspectArchitecture({ sourceFiles, modules, edges, dependencies });
      const relative = (file) => file.startsWith(`${normalizedRoot}/`) ? file.slice(normalizedRoot.length + 1) : file;
      if (result.orphaned.length || result.unusedDependencies.length || result.cycles.length) {
        this.error(`Architecture check failed: ${JSON.stringify({ orphaned: result.orphaned.map(relative), unusedDependencies: result.unusedDependencies, cycles: result.cycles.map((cycle) => cycle.map(relative)) })}`);
      }
      onInventory?.({ sourceFiles: sourceFiles.map(relative).sort(), dependencies, edges: Object.fromEntries(Object.entries(edges).map(([file, imports]) => [relative(file), imports.map(relative).sort()])) });
    },
  };
}
