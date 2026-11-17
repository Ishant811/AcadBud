import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const here = dirname(fileURLToPath(import.meta.url));
const shell = readFileSync(resolve(here, "../components/layout/WorkspaceShell.jsx"), "utf8");

test("global search exposes page shortcuts and academic results through one keyboard-driven combobox", () => {
assert.match(shell,/matchQuickNavigation\(search, groups\)/);for(const role of ['combobox','listbox','option'])assert.ok(shell.includes('role="'+role+'"'));assert.match(shell,/aria-activedescendant=/);assert.match(shell,/safeSearchIndex/);for(const key of ['ArrowDown','ArrowUp','Home','End','Enter','Escape'])assert.ok(shell.includes('"'+key+'"'));assert.match(shell,/activateSearchOption\(searchOptions\[safeSearchIndex\]\)/);
});

test("route changes move keyboard focus to the newly opened workspace heading", () => {
const routes=readFileSync(resolve(here,'WorkspacePageRoutes.jsx'),'utf8');assert.match(routes,/surface\.current\?\.querySelector\("h1"\)/);assert.match(routes,/heading\.focus\(\{ preventScroll: true \}\)/);assert.match(routes,/<Suspense[\s\S]*<RouteSurface key=\{workspace\.page\}/);
});
