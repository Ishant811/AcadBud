# AcadBud design references

## Active direction

The active product UI is the **After Dark redesign**, with the semantic palette and typography defined in `frontend/src/styles/tokens.css`. The app supports both dark and light themes; the lime accent, DM Sans interface text, and Bricolage Grotesque display text are shared across them. Current page-owned styles live alongside their feature styles and are imported through `theme-pages.css`.

Treat the running application and its current tokens as the source of truth for implementation. Do not use the older prototype below as a specification for the current colors or layout.

## Reference files in this repository

| File                                                                           | Status               | Notes                                                                                    |
| ------------------------------------------------------------------------------ | -------------------- | ---------------------------------------------------------------------------------------- |
| [`acadbud-prototype-13-reference.html`](./acadbud-prototype-13-reference.html) | Historical reference | V13 prototype retained for history. It predates After Dark and has older visual choices. |

## Earlier Studia prototypes

The project history and prior review refer to `studia_onboarding_v4`, `studia_home_dashboard`, `studia_syllabus_v2`, `studia_pyqs_v2`, and `studia_calendar`. Those source files are not present in this repository's `docs/design/` directory, so this index does not claim to represent their complete designs. Add the originals here if they need to be archived or cited as design references. The onboarding implementation currently in the app is the live source of truth for its behavior.

## Implementation notes

- Shared semantic tokens belong in `frontend/src/styles/tokens.css`.
- Use the active design tokens in new or migrated page styles; avoid adding a second legacy palette layer.
- Legacy compatibility styles remain for features that have not yet been migrated. Track their removal with the page-level CSS migration, rather than treating old prototypes as current requirements.
