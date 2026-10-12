# AcadBud frontend — Phase 1 foundation and architecture

Phase 1 establishes a reusable visual and code foundation for the React frontend while preserving existing user workflows. The self-service onboarding work shipped alongside this foundation also changes the FastAPI API and database: it adds public institution discovery, student study profiles, and cohort access requests through Alembic migration `e52a9bc71340`. Existing authentication endpoints remain in place; onboarding adds profile and access-request endpoints. The onboarding API and access-control behavior need dedicated regression coverage.

## Current visual direction — After Dark redesign

The active visual direction is the After Dark redesign. Earlier warm-paper/lagoon-teal explorations are superseded for current UI work. The files present in `docs/design/` and their status are indexed in `docs/design/README.md`.

- Default dark canvas: `#0E1014`
- Dark card surface: `#171A21`
- Subtle borders/tracks: `#272B35` / `#292E38`
- Bold lime accent: `#C8F03C`
- Display type: Bricolage Grotesque
- Interface type: DM Sans
- Rounded, distinct surfaces; pills for navigation and actions; block cards for subjects
- Dashboard deadlines and planner retain the existing structured block layout, restyled in After Dark
- Light mode remains supported using the same semantic tokens and components

`frontend/src/styles/tokens.css` is the semantic token source. `theme-shell.css` defines the shared shell, while `theme-pages.css` composes page styles such as `theme-dashboard.css`, `page-syllabus.css`, and `page-pyqs.css`. The Syllabus and Dashboard styles have been consolidated into page-owned files and no longer depend on their former legacy layout modules. Other features are still being migrated from shared compatibility rules. New feature styles should use semantic variables (`--bg`, `--surface`, `--surface2`, `--text`, `--text2`, `--line`, `--accent`, `--accentink`, `--accentsoft`, `--red`, and related tokens), not hard-coded palette values.

## Application architecture

- `frontend/src/App.jsx` is the small application entry point. It chooses the configuration, authentication, or signed-in shell state.
- `frontend/src/app/useWorkspaceController.js` coordinates the session and shell; `frontend/src/features/syllabus/useStudyWorkspace.js` owns syllabus/PYQ loading and state; `frontend/src/app/workspaceActions.js` coordinates write workflows.
- `frontend/src/app/routes.js` builds canonical nested study URLs; `/subjects/:subjectId` and `/papers/:subjectId/:topicId` keep selections shareable, while category remains a query filter. `WorkspacePageRoutes.jsx` defines the nested React Router tree and lazy-loaded feature screens; unknown paths return to Home.
- `frontend/src/app/navigation.js` defines the shared desktop and mobile destinations.
- `frontend/src/components/layout/AppShell.jsx` owns the responsive navigation, top bar, search, theme controls, alerts, and shared page frame. `WorkspacePageRoutes` owns page matching and feature-page composition.
- `frontend/src/features/` contains page modules by feature. Administration panels are separate components under `features/admin/components/`.
- `frontend/src/lib/` holds API configuration, error parsing, date formatting, the authenticated API client, feature API modules, and the TanStack Query client. Workspace collections and study data use keyed server-state queries, with the cache cleared when the session ends.

The API adapter and feature actions continue to use the existing FastAPI paths and session token behavior. AI study level is derived from the student profile when available, and plan generation relies on the backend's documented default capacity rather than duplicating it in the frontend. Question Bank navigation is hidden unless `/me/context` grants `can_manage_question_bank`; backend authorization remains authoritative. The onboarding API additions are described above.

## Shell and navigation

- Desktop sidebar with persistent collapse/expand preference.
- Mobile bottom navigation has five destinations: Home, Syllabus, PYQs, Deadlines, More.
- More opens a modal drawer with the rest of the current destinations, including Bookmarks and Settings.
- Search keeps the existing API contract and supports `/` as a keyboard shortcut.
- Theme preference persists under `acadbud_theme_v2` (and mirrors to the legacy key); sidebar collapse persists under `acadbud_sidebar_collapsed_v2`. The redesign defaults to After Dark and a compact desktop icon rail.
- The mobile drawer supports Escape, backdrop dismissal, focus trapping, body-scroll locking, and focus restoration.
- Reduced-motion preferences are respected.

## Local component primitives

The project uses the shadcn/ui copy-in pattern. Components are local React files styled by project tokens, not a remote component runtime. Existing dependencies are reused, and React Router is included for URL-based navigation.

Available primitives include Button, Card, Badge, Input, Label, Textarea, Separator, Skeleton, Avatar, Progress, Alert, Select, Checkbox, and Table under `frontend/src/components/ui/`. Feature screens are lazy-loaded so large admin screens are not included in the initial student page bundle.

Vite and `jsconfig.json` support the `@/…` source alias. Existing relative imports remain valid.

## Stylesheet layout

`frontend/src/styles/app.css` is the stylesheet entry point. `feature-styles.css` imports the shared base and retained feature modules; `theme-pages.css` imports the page-owned After Dark styles. The Syllabus and Dashboard screens use self-contained page styles. Some legacy compatibility rules remain for pages still awaiting migration, so this is an in-progress cleanup rather than a fully unified stylesheet system. `tokens.css` remains the semantic color and typography source.

## Checks

From `frontend/`:

```powershell
npm ci
npm run lint
npm test
npm run build
npm run format:check
npm run dev
```

`npm test` runs focused frontend route/query tests. Backend onboarding tests live under `backend/tests/`. Lint/build and backend regression coverage should be rerun after changes. Browser-based end-to-end testing against live API services has not been performed.

## Scope

Phase 1 adds the design tokens, local primitives, responsive shell, URL navigation, and initial feature-oriented module boundaries while retaining the current feature screens. It does not claim a complete page-by-page UX redesign, a fully split frontend state architecture, production end-to-end verification, or deployment. Those require validating the individual workflows against real student, CR, faculty, and platform-admin accounts.
