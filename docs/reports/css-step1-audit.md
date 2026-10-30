# CSS Step 1 audit

Generated 2026-10-21T19:25:43.714Z. Source CSS was not modified.

## Method and limits

- CSS is expanded from `main.jsx` stylesheet order (`index.css`, then `App.jsx` imports `app.css` and `tokens.css`), recursively following local `@import` order (7 imported file occurrences).
- Source references are collected conservatively from all identifiers in frontend JS/JSX and `index.html`, not only class literals. 13 potential dynamic class prefixes and 70 non-literal `className` expressions were found; selectors depending on detected prefixes are excluded from unused candidates.
- Candidates contain only selectors with at least one class, no referenced class token, and no ID/root/nesting/escape syntax. This can still miss runtime-generated classes, server markup, or selectors injected by third-party code; verify each candidate before applying it.
- Exact duplicate rules require the same selector, enclosing at-rules, and declarations in the same order. Only these full-block duplicates are eligible for cleanup. Same-property overrides are reported for review, not removed, because fallbacks and shorthand interactions can be intentional.

## Commands

- `npm run audit:css` writes this report without changing source CSS.
- `npm run audit:css -- --write-preview` writes candidate CSS copies and a review patch.
- `npm run audit:css -- --apply` applies the conservative unused-selector and exact-duplicate cleanup.

## Summary

- CSS file occurrences: 7
- Candidate unused selectors: 0
- Exact duplicate rule occurrences: 0
- Same-selector/same-property declarations superseded later in an identical conditional context: 357
- Dynamic expressions requiring manual review: 70

## Candidate selectors

No candidate selectors met the conservative static criteria.

## Dynamic class usage to review

- `className`
- `search ? "is-visible" : ""`
- `active ? "is-active" : ""`
- `cn("ui-alert", `ui-alert-${variant`
- `cn("ui-alert-title", className)`
- `cn("ui-alert-description", className)`
- `cn("ui-avatar", className)`
- `cn("ui-avatar-fallback", className)`
- `cn(badgeVariants({ variant`
- `cn(buttonVariants({ variant, size`
- `cn("ui-card", className)`
- `cn("ui-card-header", className)`
- `cn("ui-card-title", className)`
- `cn("ui-card-description", className)`
- `cn("ui-card-content", className)`
- `cn("ui-card-footer", className)`
- `cn("ui-input", className)`
- `cn("ui-label", className)`
- `cn("ui-progress", className)`
- `cn("ui-progress-indicator", indicatorClassName)`
- `cn("ui-select-wrap", className)`
- `cn("ui-skeleton", className)`
- `cn("ui-table", className)`
- `cn("ui-table-header", className)`
- `cn("ui-table-body", className)`
- `cn("ui-table-footer", className)`
- `cn("ui-table-row", className)`
- `cn("ui-table-head", className)`
- `cn("ui-table-cell", className)`
- `cn("ui-table-caption", className)`
- `cn("ui-textarea", className)`
- `adminSection === id ? "active" : ""`
- `theme === "system" ? "theme-option active" : "theme-option"`
- `theme === "light" ? "theme-option active" : "theme-option"`
- `theme === "dark" ? "theme-option active" : "theme-option"`
- `String(subject.id) === String(selectedSubjectId) ? "selected" : ""`
- `index === activeTopicIndex ? "active" : ""`
- `task === value ? "ai-task active" : "ai-task"`
- `announcementScope === scope ? "active" : ""`
- `notificationFilter === "unread" ? "active" : ""`
- `notificationFilter === "all" ? "active" : ""`
- `slide === index ? "active" : ""`
- `overdueCount ? "has-overdue" : ""`
- `activeFilter === id ? "active" : ""`
- `item.done ? "round-check checked" : "round-check"`
- `tab === id ? "active" : ""`
- `index === activeTopicIndex ? "is-active" : ""`
- `item < stepNumber ? "complete" : item === stepNumber ? "active" : ""`
- `item <= signupProgressStep ? "complete" : ""`
- `signupProgressStep === 1 ? "active" : signupProgressStep > 1 ? "complete" : ""`
- `signupProgressStep === 2 ? "active" : ""`
- `years === option ? "active" : ""`
- `String(subject.id) === String(selectedSubjectId) ? "active" : ""`
- `filter === key ? "active" : ""`
- `paperCategory === "pyq" ? "active" : ""`
- `paperCategory === "practice" ? "active" : ""`
- `filter === id ? "active" : ""`
- `mode === "upcoming" ? "active" : ""`
- `mode === "history" ? "active" : ""`
- `scope === id ? "active" : ""`
- `noteFilter === "unread" ? "active" : ""`
- `noteFilter === "all" ? "active" : ""`
- `aiTask === option.id ? "active" : ""`
- `theme === value ? "active" : ""`
- `palette === item.value ? "active" : ""`
- `responses[index] === value ? "selected" : ""`
- `category === "pyq" ? "active" : ""`
- `category === "practice" ? "active" : ""`

## Exact duplicate blocks

No exact duplicate blocks found.

## Same-selector overridden declarations

| Earlier declaration | Later declaration |
| --- | --- |
| `frontend/src/styles/fresh-interface.css:126` `.fresh-sidebar-logout` · `padding` | `frontend/src/styles/fresh-interface.css:128` `.fresh-sidebar-logout` · `padding` |
| `frontend/src/styles/fresh-interface.css:120` `.fresh-top-avatar` · `width` | `frontend/src/styles/fresh-interface.css:159` `.fresh-top-avatar` · `width` |
| `frontend/src/styles/fresh-interface.css:120` `.fresh-top-avatar` · `height` | `frontend/src/styles/fresh-interface.css:159` `.fresh-top-avatar` · `height` |
| `frontend/src/styles/fresh-interface.css:120` `.fresh-top-avatar` · `border-radius` | `frontend/src/styles/fresh-interface.css:159` `.fresh-top-avatar` · `border-radius` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-field textarea` · `min-height` | `frontend/src/styles/fresh-interface.css:250` `.fresh-field textarea` · `min-height` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-select-field select` · `min-height` | `frontend/src/styles/fresh-interface.css:320` `.fresh-select-field select` · `min-height` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-select-field select` · `border` | `frontend/src/styles/fresh-interface.css:320` `.fresh-select-field select` · `border` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-select-field select` · `border-radius` | `frontend/src/styles/fresh-interface.css:320` `.fresh-select-field select` · `border-radius` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-select-field select` · `padding` | `frontend/src/styles/fresh-interface.css:320` `.fresh-select-field select` · `padding` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-select-field select` · `background` | `frontend/src/styles/fresh-interface.css:320` `.fresh-select-field select` · `background` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-select-field select` · `color` | `frontend/src/styles/fresh-interface.css:320` `.fresh-select-field select` · `color` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-select-field select` · `font-size` | `frontend/src/styles/fresh-interface.css:320` `.fresh-select-field select` · `font-size` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-search input` · `min-width` | `frontend/src/styles/fresh-interface.css:340` `.fresh-search input` · `min-width` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-search input` · `border` | `frontend/src/styles/fresh-interface.css:340` `.fresh-search input` · `border` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-search input` · `outline` | `frontend/src/styles/fresh-interface.css:340` `.fresh-search input` · `outline` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-search input` · `background` | `frontend/src/styles/fresh-interface.css:340` `.fresh-search input` · `background` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-search input` · `color` | `frontend/src/styles/fresh-interface.css:340` `.fresh-search input` · `color` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-search input` · `font-size` | `frontend/src/styles/fresh-interface.css:340` `.fresh-search input` · `font-size` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-inline-select select` · `min-height` | `frontend/src/styles/fresh-interface.css:342` `.fresh-inline-select select` · `min-height` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-inline-select select` · `padding` | `frontend/src/styles/fresh-interface.css:342` `.fresh-inline-select select` · `padding` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-inline-select select` · `border` | `frontend/src/styles/fresh-interface.css:342` `.fresh-inline-select select` · `border` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-inline-select select` · `border-radius` | `frontend/src/styles/fresh-interface.css:342` `.fresh-inline-select select` · `border-radius` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-inline-select select` · `background` | `frontend/src/styles/fresh-interface.css:342` `.fresh-inline-select select` · `background` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-inline-select select` · `color` | `frontend/src/styles/fresh-interface.css:342` `.fresh-inline-select select` · `color` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-inline-select select` · `font-size` | `frontend/src/styles/fresh-interface.css:342` `.fresh-inline-select select` · `font-size` |
| `frontend/src/styles/fresh-interface.css:286` `.fresh-deadline-line` · `display` | `frontend/src/styles/fresh-interface.css:709` `.fresh-deadline-line` · `display` |
| `frontend/src/styles/fresh-interface.css:286` `.fresh-deadline-line` · `grid-template-columns` | `frontend/src/styles/fresh-interface.css:709` `.fresh-deadline-line` · `grid-template-columns` |
| `frontend/src/styles/fresh-interface.css:286` `.fresh-deadline-line` · `align-items` | `frontend/src/styles/fresh-interface.css:709` `.fresh-deadline-line` · `align-items` |
| `frontend/src/styles/fresh-interface.css:286` `.fresh-deadline-line` · `gap` | `frontend/src/styles/fresh-interface.css:709` `.fresh-deadline-line` · `gap` |
| `frontend/src/styles/fresh-interface.css:286` `.fresh-deadline-line` · `padding` | `frontend/src/styles/fresh-interface.css:709` `.fresh-deadline-line` · `padding` |
| `frontend/src/styles/fresh-interface.css:286` `.fresh-deadline-line` · `border-top` | `frontend/src/styles/fresh-interface.css:709` `.fresh-deadline-line` · `border-top` |
| `frontend/src/styles/fresh-interface.css:287` `.fresh-deadline-copy` · `display` | `frontend/src/styles/fresh-interface.css:712` `.fresh-deadline-copy` · `display` |
| `frontend/src/styles/fresh-interface.css:287` `.fresh-deadline-copy` · `min-width` | `frontend/src/styles/fresh-interface.css:712` `.fresh-deadline-copy` · `min-width` |
| `frontend/src/styles/fresh-interface.css:287` `.fresh-deadline-copy` · `gap` | `frontend/src/styles/fresh-interface.css:712` `.fresh-deadline-copy` · `gap` |
| `frontend/src/styles/fresh-interface.css:288` `.fresh-deadline-copy b` · `overflow` | `frontend/src/styles/fresh-interface.css:713` `.fresh-deadline-copy b` · `overflow` |
| `frontend/src/styles/fresh-interface.css:288` `.fresh-deadline-copy b` · `font-size` | `frontend/src/styles/fresh-interface.css:713` `.fresh-deadline-copy b` · `font-size` |
| `frontend/src/styles/fresh-interface.css:288` `.fresh-deadline-copy b` · `text-overflow` | `frontend/src/styles/fresh-interface.css:713` `.fresh-deadline-copy b` · `text-overflow` |
| `frontend/src/styles/fresh-interface.css:288` `.fresh-deadline-copy b` · `white-space` | `frontend/src/styles/fresh-interface.css:713` `.fresh-deadline-copy b` · `white-space` |
| `frontend/src/styles/fresh-interface.css:305` `.fresh-subject-rail-list` · `display` | `frontend/src/styles/fresh-interface.css:765` `.fresh-subject-rail-list` · `display` |
| `frontend/src/styles/fresh-interface.css:305` `.fresh-subject-rail-list` · `gap` | `frontend/src/styles/fresh-interface.css:765` `.fresh-subject-rail-list` · `gap` |
| `frontend/src/styles/fresh-interface.css:305` `.fresh-subject-rail-list` · `padding-top` | `frontend/src/styles/fresh-interface.css:765` `.fresh-subject-rail-list` · `padding-top` |
| `frontend/src/styles/fresh-interface.css:307` `.fresh-unit-number` · `display` | `frontend/src/styles/fresh-interface.css:794` `.fresh-unit-number` · `display` |
| `frontend/src/styles/fresh-interface.css:307` `.fresh-unit-number` · `width` | `frontend/src/styles/fresh-interface.css:794` `.fresh-unit-number` · `width` |
| `frontend/src/styles/fresh-interface.css:307` `.fresh-unit-number` · `height` | `frontend/src/styles/fresh-interface.css:794` `.fresh-unit-number` · `height` |
| `frontend/src/styles/fresh-interface.css:307` `.fresh-unit-number` · `place-items` | `frontend/src/styles/fresh-interface.css:794` `.fresh-unit-number` · `place-items` |
| `frontend/src/styles/fresh-interface.css:307` `.fresh-unit-number` · `border-radius` | `frontend/src/styles/fresh-interface.css:794` `.fresh-unit-number` · `border-radius` |
| `frontend/src/styles/fresh-interface.css:307` `.fresh-unit-number` · `color` | `frontend/src/styles/fresh-interface.css:794` `.fresh-unit-number` · `color` |
| `frontend/src/styles/fresh-interface.css:307` `.fresh-unit-number` · `font-size` | `frontend/src/styles/fresh-interface.css:794` `.fresh-unit-number` · `font-size` |
| `frontend/src/styles/fresh-interface.css:307` `.fresh-unit-number` · `font-weight` | `frontend/src/styles/fresh-interface.css:794` `.fresh-unit-number` · `font-weight` |
| `frontend/src/styles/fresh-interface.css:784` `.fresh-topic-workbench` · `padding` | `frontend/src/styles/fresh-interface.css:810` `.fresh-topic-workbench` · `padding` |
| `frontend/src/styles/fresh-interface.css:308` `.fresh-topic-status` · `display` | `frontend/src/styles/fresh-interface.css:813` `.fresh-topic-status` · `display` |
| `frontend/src/styles/fresh-interface.css:308` `.fresh-topic-status` · `align-items` | `frontend/src/styles/fresh-interface.css:813` `.fresh-topic-status` · `align-items` |
| `frontend/src/styles/fresh-interface.css:308` `.fresh-topic-status` · `gap` | `frontend/src/styles/fresh-interface.css:813` `.fresh-topic-status` · `gap` |
| `frontend/src/styles/fresh-interface.css:308` `.fresh-topic-status` · `color` | `frontend/src/styles/fresh-interface.css:813` `.fresh-topic-status` · `color` |
| `frontend/src/styles/fresh-interface.css:631` `.fresh-dashboard-split` · `grid-template-columns` | `frontend/src/styles/fresh-interface.css:864` `.fresh-dashboard-split` · `grid-template-columns` |
| `frontend/src/styles/fresh-interface.css:629` `.fresh-progress-hero` · `grid-template-columns` | `frontend/src/styles/fresh-interface.css:865` `.fresh-progress-hero` · `grid-template-columns` |
| `frontend/src/styles/fresh-interface.css:559` `.fresh-revision-controls` · `display` | `frontend/src/styles/fresh-interface.css:927` `.fresh-revision-controls` · `display` |
| `frontend/src/styles/fresh-interface.css:559` `.fresh-revision-controls` · `align-items` | `frontend/src/styles/fresh-interface.css:927` `.fresh-revision-controls` · `align-items` |
| `frontend/src/styles/fresh-interface.css:559` `.fresh-revision-controls` · `gap` | `frontend/src/styles/fresh-interface.css:927` `.fresh-revision-controls` · `gap` |
| `frontend/src/styles/fresh-interface.css:559` `.fresh-revision-controls` · `padding-bottom` | `frontend/src/styles/fresh-interface.css:927` `.fresh-revision-controls` · `padding-bottom` |
| `frontend/src/styles/fresh-interface.css:559` `.fresh-revision-controls` · `border-bottom` | `frontend/src/styles/fresh-interface.css:927` `.fresh-revision-controls` · `border-bottom` |
| `frontend/src/styles/fresh-interface.css:560` `.fresh-revision-controls .fresh-field` · `min-width` | `frontend/src/styles/fresh-interface.css:929` `.fresh-revision-controls .fresh-field` · `min-width` |
| `frontend/src/styles/fresh-interface.css:343` `.fresh-result-count` · `padding` | `frontend/src/styles/fresh-interface.css:930` `.fresh-result-count` · `padding` |
| `frontend/src/styles/fresh-interface.css:343` `.fresh-result-count` · `color` | `frontend/src/styles/fresh-interface.css:930` `.fresh-result-count` · `color` |
| `frontend/src/styles/fresh-interface.css:343` `.fresh-result-count` · `font-size` | `frontend/src/styles/fresh-interface.css:930` `.fresh-result-count` · `font-size` |
| `frontend/src/styles/fresh-interface.css:343` `.fresh-result-count` · `white-space` | `frontend/src/styles/fresh-interface.css:930` `.fresh-result-count` · `white-space` |
| `frontend/src/styles/fresh-interface.css:704` `.fresh-course-board` · `min-width` | `frontend/src/styles/fresh-interface.css:942` `.fresh-course-board` · `min-width` |
| `frontend/src/styles/fresh-interface.css:704` `.fresh-signal-board` · `min-width` | `frontend/src/styles/fresh-interface.css:942` `.fresh-signal-board` · `min-width` |
| `frontend/src/styles/fresh-interface.css:382` `.fresh-wire-feed` · `min-width` | `frontend/src/styles/fresh-interface.css:942` `.fresh-wire-feed` · `min-width` |
| `frontend/src/styles/fresh-interface.css:382` `.fresh-notification-rail` · `min-width` | `frontend/src/styles/fresh-interface.css:942` `.fresh-notification-rail` · `min-width` |
| `frontend/src/styles/fresh-interface.css:644` `.fresh-result-count` · `padding` | `frontend/src/styles/fresh-interface.css:946` `.fresh-result-count` · `padding` |
| `frontend/src/styles/fresh-interface.css:218` `.fresh-surface` · `border-radius` | `frontend/src/styles/fresh-interface.css:1009` `.fresh-surface` · `border-radius` |
| `frontend/src/styles/fresh-interface.css:218` `.fresh-surface` · `background` | `frontend/src/styles/fresh-interface.css:1009` `.fresh-surface` · `background` |
| `frontend/src/styles/fresh-interface.css:218` `.fresh-surface` · `box-shadow` | `frontend/src/styles/fresh-interface.css:1009` `.fresh-surface` · `box-shadow` |
| `frontend/src/styles/fresh-interface.css:201` `.fresh-page-head` · `gap` | `frontend/src/styles/fresh-interface.css:1017` `.fresh-page-head` · `gap` |
| `frontend/src/styles/fresh-interface.css:204` `.fresh-page-head h1` · `letter-spacing` | `frontend/src/styles/fresh-interface.css:1021` `.fresh-page-head h1` · `letter-spacing` |
| `frontend/src/styles/fresh-interface.css:206` `.fresh-page-head p` · `max-width` | `frontend/src/styles/fresh-interface.css:1024` `.fresh-page-head p` · `max-width` |
| `frontend/src/styles/fresh-interface.css:203` `.fresh-overline` · `letter-spacing` | `frontend/src/styles/fresh-interface.css:1027` `.fresh-overline` · `letter-spacing` |
| `frontend/src/styles/fresh-interface.css:264` `.fresh-progress-hero` · `grid-template-columns` | `frontend/src/styles/fresh-interface.css:1072` `.fresh-progress-hero` · `grid-template-columns` |
| `frontend/src/styles/fresh-interface.css:264` `.fresh-progress-hero` · `gap` | `frontend/src/styles/fresh-interface.css:1072` `.fresh-progress-hero` · `gap` |
| `frontend/src/styles/fresh-interface.css:264` `.fresh-progress-hero` · `min-height` | `frontend/src/styles/fresh-interface.css:1072` `.fresh-progress-hero` · `min-height` |
| `frontend/src/styles/fresh-interface.css:264` `.fresh-progress-hero` · `padding` | `frontend/src/styles/fresh-interface.css:1072` `.fresh-progress-hero` · `padding` |
| `frontend/src/styles/fresh-interface.css:264` `.fresh-progress-hero` · `border-radius` | `frontend/src/styles/fresh-interface.css:1072` `.fresh-progress-hero` · `border-radius` |
| `frontend/src/styles/fresh-interface.css:268` `.fresh-progress-hero h2` · `margin` | `frontend/src/styles/fresh-interface.css:1082` `.fresh-progress-hero h2` · `margin` |
| `frontend/src/styles/fresh-interface.css:268` `.fresh-progress-hero h2` · `font-size` | `frontend/src/styles/fresh-interface.css:1082` `.fresh-progress-hero h2` · `font-size` |
| `frontend/src/styles/fresh-interface.css:269` `.fresh-progress-hero p` · `font-size` | `frontend/src/styles/fresh-interface.css:1086` `.fresh-progress-hero p` · `font-size` |
| `frontend/src/styles/fresh-interface.css:269` `.fresh-progress-hero p` · `line-height` | `frontend/src/styles/fresh-interface.css:1086` `.fresh-progress-hero p` · `line-height` |
| `frontend/src/styles/fresh-interface.css:688` `.fresh-hero-detail` · `gap` | `frontend/src/styles/fresh-interface.css:1090` `.fresh-hero-detail` · `gap` |
| `frontend/src/styles/fresh-interface.css:688` `.fresh-hero-detail` · `margin-top` | `frontend/src/styles/fresh-interface.css:1090` `.fresh-hero-detail` · `margin-top` |
| `frontend/src/styles/fresh-interface.css:694` `.fresh-ring` · `width` | `frontend/src/styles/fresh-interface.css:1094` `.fresh-ring` · `width` |
| `frontend/src/styles/fresh-interface.css:694` `.fresh-ring` · `height` | `frontend/src/styles/fresh-interface.css:1094` `.fresh-ring` · `height` |
| `frontend/src/styles/fresh-interface.css:695` `.fresh-ring::before` · `inset` | `frontend/src/styles/fresh-interface.css:1098` `.fresh-ring::before` · `inset` |
| `frontend/src/styles/fresh-interface.css:697` `.fresh-ring strong` · `font-size` | `frontend/src/styles/fresh-interface.css:1101` `.fresh-ring strong` · `font-size` |
| `frontend/src/styles/fresh-interface.css:693` `.fresh-hero-track-area` · `gap` | `frontend/src/styles/fresh-interface.css:1104` `.fresh-hero-track-area` · `gap` |
| `frontend/src/styles/fresh-interface.css:699` `.fresh-hero-ring-caption` · `font-size` | `frontend/src/styles/fresh-interface.css:1107` `.fresh-hero-ring-caption` · `font-size` |
| `frontend/src/styles/fresh-interface.css:331` `.fresh-question-topic-banner` · `padding` | `frontend/src/styles/fresh-interface.css:1118` `.fresh-question-topic-banner` · `padding` |
| `frontend/src/styles/fresh-interface.css:331` `.fresh-question-topic-banner` · `border-radius` | `frontend/src/styles/fresh-interface.css:1118` `.fresh-question-topic-banner` · `border-radius` |
| `frontend/src/styles/fresh-interface.css:344` `.fresh-question-stream` · `display` | `frontend/src/styles/fresh-interface.css:1123` `.fresh-question-stream` · `display` |
| `frontend/src/styles/fresh-interface.css:344` `.fresh-question-stream` · `gap` | `frontend/src/styles/fresh-interface.css:1123` `.fresh-question-stream` · `gap` |
| `frontend/src/styles/fresh-interface.css:345` `.fresh-question-entry` · `grid-template-columns` | `frontend/src/styles/fresh-interface.css:1132` `.fresh-question-entry` · `grid-template-columns` |
| `frontend/src/styles/fresh-interface.css:345` `.fresh-question-entry` · `gap` | `frontend/src/styles/fresh-interface.css:1132` `.fresh-question-entry` · `gap` |
| `frontend/src/styles/fresh-interface.css:345` `.fresh-question-entry` · `padding` | `frontend/src/styles/fresh-interface.css:1132` `.fresh-question-entry` · `padding` |
| `frontend/src/styles/fresh-interface.css:345` `.fresh-question-entry` · `border` | `frontend/src/styles/fresh-interface.css:1132` `.fresh-question-entry` · `border` |
| `frontend/src/styles/fresh-interface.css:345` `.fresh-question-entry` · `border-radius` | `frontend/src/styles/fresh-interface.css:1132` `.fresh-question-entry` · `border-radius` |
| `frontend/src/styles/fresh-interface.css:345` `.fresh-question-entry` · `background` | `frontend/src/styles/fresh-interface.css:1132` `.fresh-question-entry` · `background` |
| `frontend/src/styles/fresh-interface.css:345` `.fresh-question-entry` · `box-shadow` | `frontend/src/styles/fresh-interface.css:1132` `.fresh-question-entry` · `box-shadow` |
| `frontend/src/styles/fresh-interface.css:346` `.fresh-question-entry-index` · `align-content` | `frontend/src/styles/fresh-interface.css:1144` `.fresh-question-entry-index` · `align-content` |
| `frontend/src/styles/fresh-interface.css:346` `.fresh-question-entry-index` · `justify-items` | `frontend/src/styles/fresh-interface.css:1144` `.fresh-question-entry-index` · `justify-items` |
| `frontend/src/styles/fresh-interface.css:346` `.fresh-question-entry-index` · `font-size` | `frontend/src/styles/fresh-interface.css:1144` `.fresh-question-entry-index` · `font-size` |
| `frontend/src/styles/fresh-interface.css:349` `.fresh-question-meta-line` · `margin-bottom` | `frontend/src/styles/fresh-interface.css:1153` `.fresh-question-meta-line` · `margin-bottom` |
| `frontend/src/styles/fresh-interface.css:350` `.fresh-question-text` · `font-size` | `frontend/src/styles/fresh-interface.css:1156` `.fresh-question-text` · `font-size` |
| `frontend/src/styles/fresh-interface.css:350` `.fresh-question-text` · `line-height` | `frontend/src/styles/fresh-interface.css:1156` `.fresh-question-text` · `line-height` |
| `frontend/src/styles/fresh-interface.css:338` `.fresh-question-controls` · `padding` | `frontend/src/styles/fresh-interface.css:1161` `.fresh-question-controls` · `padding` |
| `frontend/src/styles/fresh-interface.css:357` `.fresh-question-entry-actions` · `margin-top` | `frontend/src/styles/fresh-interface.css:1168` `.fresh-question-entry-actions` · `margin-top` |
| `frontend/src/styles/fresh-interface.css:830` `.fresh-admin-kpis` · `grid-template-columns` | `frontend/src/styles/fresh-interface.css:1173` `.fresh-admin-kpis` · `grid-template-columns` |
| `frontend/src/styles/fresh-interface.css:830` `.fresh-admin-kpis` · `gap` | `frontend/src/styles/fresh-interface.css:1173` `.fresh-admin-kpis` · `gap` |
| `frontend/src/styles/fresh-interface.css:840` `.fresh-admin-record` · `padding` | `frontend/src/styles/fresh-interface.css:1207` `.fresh-admin-record` · `padding` |
| `frontend/src/styles/fresh-interface.css:840` `.fresh-user-record` · `padding` | `frontend/src/styles/fresh-interface.css:1207` `.fresh-user-record` · `padding` |
| `frontend/src/styles/fresh-interface.css:843` `.fresh-admin-record-copy b` · `font-size` | `frontend/src/styles/fresh-interface.css:1211` `.fresh-admin-record-copy b` · `font-size` |
| `frontend/src/styles/fresh-interface.css:843` `.fresh-user-record-body b` · `font-size` | `frontend/src/styles/fresh-interface.css:1211` `.fresh-user-record-body b` · `font-size` |
| `frontend/src/styles/fresh-interface.css:844` `.fresh-admin-record-copy small` · `font-size` | `frontend/src/styles/fresh-interface.css:1221` `.fresh-admin-record-copy small` · `font-size` |
| `frontend/src/styles/fresh-interface.css:844` `.fresh-user-record-body small` · `font-size` | `frontend/src/styles/fresh-interface.css:1221` `.fresh-user-record-body small` · `font-size` |
| `frontend/src/styles/fresh-interface.css:981` `.fresh-platform-workstream` · `box-shadow` | `frontend/src/styles/fresh-interface.css:1226` `.fresh-platform-workstream` · `box-shadow` |
| `frontend/src/styles/fresh-interface.css:987` `.fresh-platform-workstream p` · `min-height` | `frontend/src/styles/fresh-interface.css:1235` `.fresh-platform-workstream p` · `min-height` |
| `frontend/src/styles/fresh-interface.css:987` `.fresh-platform-workstream p` · `font-size` | `frontend/src/styles/fresh-interface.css:1235` `.fresh-platform-workstream p` · `font-size` |
| `frontend/src/styles/fresh-interface.css:619` `.fresh-page-head` · `gap` | `frontend/src/styles/fresh-interface.css:1264` `.fresh-page-head` · `gap` |
| `frontend/src/styles/fresh-interface.css:619` `.fresh-page-head` · `padding-bottom` | `frontend/src/styles/fresh-interface.css:1264` `.fresh-page-head` · `padding-bottom` |
| `frontend/src/styles/fresh-interface.css:865` `.fresh-progress-hero` · `grid-template-columns` | `frontend/src/styles/fresh-interface.css:1281` `.fresh-progress-hero` · `grid-template-columns` |
| `frontend/src/styles/fresh-interface.css:629` `.fresh-progress-hero` · `gap` | `frontend/src/styles/fresh-interface.css:1281` `.fresh-progress-hero` · `gap` |
| `frontend/src/styles/fresh-interface.css:629` `.fresh-progress-hero` · `min-height` | `frontend/src/styles/fresh-interface.css:1281` `.fresh-progress-hero` · `min-height` |
| `frontend/src/styles/fresh-interface.css:629` `.fresh-progress-hero` · `padding` | `frontend/src/styles/fresh-interface.css:1281` `.fresh-progress-hero` · `padding` |
| `frontend/src/styles/fresh-interface.css:630` `.fresh-progress-hero h2` · `font-size` | `frontend/src/styles/fresh-interface.css:1288` `.fresh-progress-hero h2` · `font-size` |
| `frontend/src/styles/fresh-interface.css:866` `.fresh-hero-track-area` · `justify-items` | `frontend/src/styles/fresh-interface.css:1306` `.fresh-hero-track-area` · `justify-items` |
| `frontend/src/styles/fresh-interface.css:867` `.fresh-ring` · `width` | `frontend/src/styles/fresh-interface.css:1313` `.fresh-ring` · `width` |
| `frontend/src/styles/fresh-interface.css:867` `.fresh-ring` · `height` | `frontend/src/styles/fresh-interface.css:1313` `.fresh-ring` · `height` |
| `frontend/src/styles/fresh-interface.css:868` `.fresh-ring::before` · `inset` | `frontend/src/styles/fresh-interface.css:1317` `.fresh-ring::before` · `inset` |
| `frontend/src/styles/fresh-interface.css:869` `.fresh-ring strong` · `font-size` | `frontend/src/styles/fresh-interface.css:1320` `.fresh-ring strong` · `font-size` |
| `frontend/src/styles/fresh-interface.css:645` `.fresh-question-entry` · `grid-template-columns` | `frontend/src/styles/fresh-interface.css:1327` `.fresh-question-entry` · `grid-template-columns` |
| `frontend/src/styles/fresh-interface.css:645` `.fresh-question-entry` · `gap` | `frontend/src/styles/fresh-interface.css:1327` `.fresh-question-entry` · `gap` |
| `frontend/src/styles/fresh-interface.css:645` `.fresh-question-entry` · `padding` | `frontend/src/styles/fresh-interface.css:1327` `.fresh-question-entry` · `padding` |
| `frontend/src/styles/fresh-interface.css:646` `.fresh-question-entry-index` · `font-size` | `frontend/src/styles/fresh-interface.css:1332` `.fresh-question-entry-index` · `font-size` |
| `frontend/src/styles/fresh-interface.css:888` `.fresh-admin-kpis` · `grid-template-columns` | `frontend/src/styles/fresh-interface.css:1345` `.fresh-admin-kpis` · `grid-template-columns` |
| `frontend/src/styles/fresh-entry-experience.css:40` `.fresh-onboarding-rail` · `padding` | `frontend/src/styles/fresh-entry-experience.css:127` `.fresh-onboarding-rail` · `padding` |
| `frontend/src/styles/fresh-entry-experience.css:251` `.fresh-provider-password > input` · `border-radius` | `frontend/src/styles/fresh-entry-experience.css:265` `.fresh-provider-password > input` · `border-radius` |
| `frontend/src/styles/fresh-entry-experience.css:118` `.fresh-auth-provider-panel` · `padding` | `frontend/src/styles/fresh-entry-experience.css:300` `.fresh-auth-provider-panel` · `padding` |
| `frontend/src/styles/fresh-entry-experience.css:118` `.fresh-auth-provider-panel` · `border` | `frontend/src/styles/fresh-entry-experience.css:300` `.fresh-auth-provider-panel` · `border` |
| `frontend/src/styles/fresh-entry-experience.css:118` `.fresh-auth-provider-panel` · `background` | `frontend/src/styles/fresh-entry-experience.css:300` `.fresh-auth-provider-panel` · `background` |
| `frontend/src/styles/fresh-interface.css:170` `.fresh-content` · `min-width` | `frontend/src/styles/fresh-finish-polish.css:8` `.fresh-content` · `min-width` |
| `frontend/src/styles/fresh-interface.css:200` `.fresh-workspace` · `gap` | `frontend/src/styles/fresh-finish-polish.css:12` `.fresh-workspace` · `gap` |
| `frontend/src/styles/fresh-interface.css:201` `.fresh-page-head` · `align-items` | `frontend/src/styles/fresh-finish-polish.css:19` `.fresh-page-head` · `align-items` |
| `frontend/src/styles/fresh-interface.css:204` `.fresh-page-head h1` · `line-height` | `frontend/src/styles/fresh-finish-polish.css:23` `.fresh-page-head h1` · `line-height` |
| `frontend/src/styles/fresh-interface.css:206` `.fresh-page-head p` · `line-height` | `frontend/src/styles/fresh-finish-polish.css:29` `.fresh-page-head p` · `line-height` |
| `frontend/src/styles/fresh-interface.css:207` `.fresh-page-actions` · `display` | `frontend/src/styles/fresh-finish-polish.css:34` `.fresh-page-actions` · `display` |
| `frontend/src/styles/fresh-interface.css:207` `.fresh-page-actions` · `align-items` | `frontend/src/styles/fresh-finish-polish.css:34` `.fresh-page-actions` · `align-items` |
| `frontend/src/styles/fresh-interface.css:207` `.fresh-page-actions` · `flex-wrap` | `frontend/src/styles/fresh-finish-polish.css:34` `.fresh-page-actions` · `flex-wrap` |
| `frontend/src/styles/fresh-interface.css:207` `.fresh-page-actions` · `gap` | `frontend/src/styles/fresh-finish-polish.css:34` `.fresh-page-actions` · `gap` |
| `frontend/src/styles/fresh-interface.css:207` `.fresh-button-group` · `display` | `frontend/src/styles/fresh-finish-polish.css:34` `.fresh-button-group` · `display` |
| `frontend/src/styles/fresh-interface.css:207` `.fresh-button-group` · `align-items` | `frontend/src/styles/fresh-finish-polish.css:34` `.fresh-button-group` · `align-items` |
| `frontend/src/styles/fresh-interface.css:207` `.fresh-button-group` · `flex-wrap` | `frontend/src/styles/fresh-finish-polish.css:34` `.fresh-button-group` · `flex-wrap` |
| `frontend/src/styles/fresh-interface.css:207` `.fresh-button-group` · `gap` | `frontend/src/styles/fresh-finish-polish.css:34` `.fresh-button-group` · `gap` |
| `frontend/src/styles/fresh-interface.css:255` `.fresh-form-actions` · `display` | `frontend/src/styles/fresh-finish-polish.css:34` `.fresh-form-actions` · `display` |
| `frontend/src/styles/fresh-interface.css:255` `.fresh-form-actions` · `align-items` | `frontend/src/styles/fresh-finish-polish.css:34` `.fresh-form-actions` · `align-items` |
| `frontend/src/styles/fresh-interface.css:255` `.fresh-form-actions` · `flex-wrap` | `frontend/src/styles/fresh-finish-polish.css:34` `.fresh-form-actions` · `flex-wrap` |
| `frontend/src/styles/fresh-interface.css:255` `.fresh-form-actions` · `gap` | `frontend/src/styles/fresh-finish-polish.css:34` `.fresh-form-actions` · `gap` |
| `frontend/src/styles/fresh-interface.css:208` `.fresh-action` · `min-height` | `frontend/src/styles/fresh-finish-polish.css:53` `.fresh-action` · `min-height` |
| `frontend/src/styles/fresh-interface.css:208` `.fresh-action` · `transition` | `frontend/src/styles/fresh-finish-polish.css:53` `.fresh-action` · `transition` |
| `frontend/src/styles/fresh-interface.css:105` `.fresh-nav-item:active` · `transform` | `frontend/src/styles/fresh-finish-polish.css:62` `.fresh-nav-item:active` · `transform` |
| `frontend/src/styles/fresh-interface.css:533` `.fresh-check-filter input` · `accent-color` | `frontend/src/styles/fresh-finish-polish.css:110` `.fresh-check-filter input` · `accent-color` |
| `frontend/src/styles/fresh-interface.css:551` `.fresh-option-row input[type="checkbox"]` · `accent-color` | `frontend/src/styles/fresh-finish-polish.css:110` `.fresh-option-row input[type="checkbox"]` · `accent-color` |
| `frontend/src/styles/fresh-interface.css:222` `.fresh-section-title` · `gap` | `frontend/src/styles/fresh-finish-polish.css:121` `.fresh-section-title` · `gap` |
| `frontend/src/styles/fresh-interface.css:224` `.fresh-section-title p` · `line-height` | `frontend/src/styles/fresh-finish-polish.css:125` `.fresh-section-title p` · `line-height` |
| `frontend/src/styles/fresh-interface.css:229` `.fresh-body-copy` · `line-height` | `frontend/src/styles/fresh-finish-polish.css:125` `.fresh-body-copy` · `line-height` |
| `frontend/src/styles/fresh-interface.css:230` `.fresh-data-note` · `line-height` | `frontend/src/styles/fresh-finish-polish.css:125` `.fresh-data-note` · `line-height` |
| `frontend/src/styles/fresh-interface.css:225` `.fresh-tag` · `white-space` | `frontend/src/styles/fresh-finish-polish.css:133` `.fresh-tag` · `white-space` |
| `frontend/src/styles/fresh-interface.css:242` `.fresh-empty` · `align-items` | `frontend/src/styles/fresh-finish-polish.css:139` `.fresh-empty` · `align-items` |
| `frontend/src/styles/fresh-interface.css:242` `.fresh-empty` · `padding` | `frontend/src/styles/fresh-finish-polish.css:139` `.fresh-empty` · `padding` |
| `frontend/src/styles/fresh-interface.css:911` `.fresh-calendar-agenda > div:not(:first-child)` · `gap` | `frontend/src/styles/fresh-finish-polish.css:195` `.fresh-calendar-agenda > div:not(:first-child)` · `gap` |
| `frontend/src/styles/fresh-interface.css:729` `.fresh-course-row` · `transition` | `frontend/src/styles/fresh-finish-polish.css:201` `.fresh-course-row` · `transition` |
| `frontend/src/styles/fresh-interface.css:740` `.fresh-topic-signal` · `transition` | `frontend/src/styles/fresh-finish-polish.css:201` `.fresh-topic-signal` · `transition` |
| `frontend/src/styles/fresh-interface.css:787` `.fresh-filter-rail button` · `min-height` | `frontend/src/styles/fresh-finish-polish.css:217` `.fresh-filter-rail button` · `min-height` |
| `frontend/src/styles/fresh-interface.css:370` `.fresh-mode-switch button` · `min-height` | `frontend/src/styles/fresh-finish-polish.css:217` `.fresh-mode-switch button` · `min-height` |
| `frontend/src/styles/fresh-interface.css:836` `.fresh-admin-table` · `border-collapse` | `frontend/src/styles/fresh-finish-polish.css:231` `.fresh-admin-table` · `border-collapse` |
| `frontend/src/styles/fresh-interface.css:487` `.fresh-cohort-table` · `border-collapse` | `frontend/src/styles/fresh-finish-polish.css:231` `.fresh-cohort-table` · `border-collapse` |
| `frontend/src/styles/fresh-interface.css:567` `.fresh-revision-copy p` · `margin` | `frontend/src/styles/fresh-finish-polish.css:262` `.fresh-revision-copy p` · `margin` |
| `frontend/src/styles/fresh-interface.css:567` `.fresh-revision-copy p` · `color` | `frontend/src/styles/fresh-finish-polish.css:262` `.fresh-revision-copy p` · `color` |
| `frontend/src/styles/fresh-interface.css:567` `.fresh-revision-copy p` · `font-size` | `frontend/src/styles/fresh-finish-polish.css:262` `.fresh-revision-copy p` · `font-size` |
| `frontend/src/styles/fresh-interface.css:567` `.fresh-revision-copy p` · `line-height` | `frontend/src/styles/fresh-finish-polish.css:262` `.fresh-revision-copy p` · `line-height` |
| `frontend/src/styles/fresh-interface.css:567` `.fresh-revision-copy p` · `white-space` | `frontend/src/styles/fresh-finish-polish.css:262` `.fresh-revision-copy p` · `white-space` |
| `frontend/src/styles/fresh-interface.css:567` `.fresh-revision-copy p` · `overflow-wrap` | `frontend/src/styles/fresh-finish-polish.css:262` `.fresh-revision-copy p` · `overflow-wrap` |
| `frontend/src/styles/fresh-interface.css:145` `.fresh-mobile-menu` · `width` | `frontend/src/styles/fresh-finish-polish.css:312` `.fresh-mobile-menu` · `width` |
| `frontend/src/styles/fresh-interface.css:145` `.fresh-mobile-menu` · `height` | `frontend/src/styles/fresh-finish-polish.css:312` `.fresh-mobile-menu` · `height` |
| `frontend/src/styles/fresh-interface.css:145` `.fresh-mobile-search` · `width` | `frontend/src/styles/fresh-finish-polish.css:312` `.fresh-mobile-search` · `width` |
| `frontend/src/styles/fresh-interface.css:145` `.fresh-mobile-search` · `height` | `frontend/src/styles/fresh-finish-polish.css:312` `.fresh-mobile-search` · `height` |
| `frontend/src/styles/fresh-interface.css:157` `.fresh-round-icon` · `flex` | `frontend/src/styles/fresh-finish-polish.css:312` `.fresh-round-icon` · `flex` |
| `frontend/src/styles/fresh-interface.css:157` `.fresh-round-icon` · `width` | `frontend/src/styles/fresh-finish-polish.css:312` `.fresh-round-icon` · `width` |
| `frontend/src/styles/fresh-interface.css:157` `.fresh-round-icon` · `height` | `frontend/src/styles/fresh-finish-polish.css:312` `.fresh-round-icon` · `height` |
| `frontend/src/styles/fresh-interface.css:194` `.fresh-drawer-account button` · `width` | `frontend/src/styles/fresh-finish-polish.css:329` `.fresh-drawer-account button` · `width` |
| `frontend/src/styles/fresh-interface.css:194` `.fresh-drawer-account button` · `height` | `frontend/src/styles/fresh-finish-polish.css:329` `.fresh-drawer-account button` · `height` |
| `frontend/src/styles/fresh-interface.css:606` `.fresh-global-search` · `display` | `frontend/src/styles/fresh-finish-polish.css:387` `.fresh-global-search` · `display !important` |
| `frontend/src/styles/fresh-interface.css:607` `.fresh-global-search.is-open` · `display` | `frontend/src/styles/fresh-finish-polish.css:387` `.fresh-global-search.is-open` · `display !important` |
| `frontend/src/styles/fresh-interface.css:610` `.fresh-mobile-searchbar` · `padding` | `frontend/src/styles/fresh-finish-polish.css:392` `.fresh-mobile-searchbar` · `padding` |
| `frontend/src/styles/fresh-interface.css:610` `.fresh-mobile-searchbar` · `background` | `frontend/src/styles/fresh-finish-polish.css:392` `.fresh-mobile-searchbar` · `background` |
| `frontend/src/styles/fresh-interface.css:958` `.fresh-mobile-searchbar .fresh-search-results` · `max-height` | `frontend/src/styles/fresh-finish-polish.css:413` `.fresh-mobile-searchbar .fresh-search-results` · `max-height` |
| `frontend/src/styles/fresh-interface.css:623` `.fresh-page-actions > .fresh-action` · `flex` | `frontend/src/styles/fresh-finish-polish.css:425` `.fresh-page-actions > .fresh-action` · `flex` |
| `frontend/src/styles/fresh-interface.css:623` `.fresh-button-group > .fresh-action` · `flex` | `frontend/src/styles/fresh-finish-polish.css:425` `.fresh-button-group > .fresh-action` · `flex` |
| `frontend/src/styles/fresh-interface.css:259` `.fresh-loading-lines` · `display` | `frontend/src/styles/fresh-finish-polish.css:506` `.fresh-loading-lines` · `display` |
| `frontend/src/styles/fresh-interface.css:259` `.fresh-loading-lines` · `gap` | `frontend/src/styles/fresh-finish-polish.css:506` `.fresh-loading-lines` · `gap` |
| `frontend/src/styles/fresh-interface.css:1281` `.fresh-progress-hero` · `padding` | `frontend/src/styles/fresh-finish-polish.css:538` `.fresh-progress-hero` · `padding` |
| `frontend/src/styles/fresh-interface.css:1281` `.fresh-progress-hero` · `gap` | `frontend/src/styles/fresh-finish-polish.css:538` `.fresh-progress-hero` · `gap` |
| `frontend/src/styles/fresh-interface.css:1288` `.fresh-progress-hero h2` · `font-size` | `frontend/src/styles/fresh-finish-polish.css:539` `.fresh-progress-hero h2` · `font-size` |
| `frontend/src/styles/fresh-interface.css:1291` `.fresh-progress-hero p` · `max-width` | `frontend/src/styles/fresh-finish-polish.css:540` `.fresh-progress-hero p` · `max-width` |
| `frontend/src/styles/fresh-interface.css:1291` `.fresh-progress-hero p` · `font-size` | `frontend/src/styles/fresh-finish-polish.css:540` `.fresh-progress-hero p` · `font-size` |
| `frontend/src/styles/fresh-interface.css:1295` `.fresh-hero-detail` · `gap` | `frontend/src/styles/fresh-finish-polish.css:541` `.fresh-hero-detail` · `gap` |
| `frontend/src/styles/fresh-interface.css:1295` `.fresh-hero-detail` · `margin-top` | `frontend/src/styles/fresh-finish-polish.css:541` `.fresh-hero-detail` · `margin-top` |
| `frontend/src/styles/fresh-interface.css:1300` `.fresh-hero-detail strong` · `font-size` | `frontend/src/styles/fresh-finish-polish.css:544` `.fresh-hero-detail strong` · `font-size` |
| `frontend/src/styles/fresh-interface.css:1303` `.fresh-hero-detail span` · `font-size` | `frontend/src/styles/fresh-finish-polish.css:545` `.fresh-hero-detail span` · `font-size` |
| `frontend/src/styles/fresh-interface.css:1306` `.fresh-hero-track-area` · `margin-top` | `frontend/src/styles/fresh-finish-polish.css:546` `.fresh-hero-track-area` · `margin-top` |
| `frontend/src/styles/fresh-interface.css:1313` `.fresh-ring` · `width` | `frontend/src/styles/fresh-finish-polish.css:547` `.fresh-ring` · `width` |
| `frontend/src/styles/fresh-interface.css:1313` `.fresh-ring` · `height` | `frontend/src/styles/fresh-finish-polish.css:547` `.fresh-ring` · `height` |
| `frontend/src/styles/fresh-interface.css:1369` `.fresh-progress-hero` · `grid-template-columns` | `frontend/src/styles/fresh-finish-polish.css:551` `.fresh-progress-hero` · `grid-template-columns` |
| `frontend/src/styles/fresh-interface.css:1372` `.fresh-hero-track-area` · `grid-column` | `frontend/src/styles/fresh-finish-polish.css:554` `.fresh-hero-track-area` · `grid-column` |
| `frontend/src/styles/fresh-interface.css:1372` `.fresh-hero-track-area` · `grid-row` | `frontend/src/styles/fresh-finish-polish.css:554` `.fresh-hero-track-area` · `grid-row` |
| `frontend/src/styles/fresh-interface.css:1372` `.fresh-hero-track-area` · `justify-items` | `frontend/src/styles/fresh-finish-polish.css:554` `.fresh-hero-track-area` · `justify-items` |
| `frontend/src/styles/fresh-interface.css:1372` `.fresh-hero-track-area` · `margin-top` | `frontend/src/styles/fresh-finish-polish.css:554` `.fresh-hero-track-area` · `margin-top` |
| `frontend/src/styles/fresh-interface.css:856` `.fresh-topic-admin-list` · `gap` | `frontend/src/styles/fresh-finish-polish.css:756` `.fresh-topic-admin-list` · `gap` |
| `frontend/src/styles/fresh-interface.css:889` `.fresh-admin-subject-browser` · `grid-template-columns` | `frontend/src/styles/fresh-finish-polish.css:833` `.fresh-admin-subject-browser` · `grid-template-columns` |
| `frontend/src/styles/fresh-interface.css:507` `.fresh-admin-layout` · `grid-template-columns` | `frontend/src/styles/fresh-finish-polish.css:866` `.fresh-admin-layout` · `grid-template-columns` |
| `frontend/src/styles/fresh-interface.css:507` `.fresh-admin-layout` · `gap` | `frontend/src/styles/fresh-finish-polish.css:866` `.fresh-admin-layout` · `gap` |
| `frontend/src/styles/fresh-interface.css:831` `.fresh-admin-rail` · `padding` | `frontend/src/styles/fresh-finish-polish.css:870` `.fresh-admin-rail` · `padding` |
| `frontend/src/styles/fresh-interface.css:831` `.fresh-admin-rail` · `border-radius` | `frontend/src/styles/fresh-finish-polish.css:870` `.fresh-admin-rail` · `border-radius` |
| `frontend/src/styles/fresh-interface.css:832` `.fresh-admin-rail button` · `min-height` | `frontend/src/styles/fresh-finish-polish.css:874` `.fresh-admin-rail button` · `min-height` |
| `frontend/src/styles/fresh-interface.css:832` `.fresh-admin-rail button` · `padding` | `frontend/src/styles/fresh-finish-polish.css:874` `.fresh-admin-rail button` · `padding` |
| `frontend/src/styles/fresh-interface.css:832` `.fresh-admin-rail button` · `border-radius` | `frontend/src/styles/fresh-finish-polish.css:874` `.fresh-admin-rail button` · `border-radius` |
| `frontend/src/styles/fresh-interface.css:855` `.fresh-admin-subject-browser` · `display` | `frontend/src/styles/fresh-finish-polish.css:1011` `.fresh-admin-subject-browser` · `display` |
| `frontend/src/styles/fresh-interface.css:855` `.fresh-admin-subject-browser` · `grid-template-columns` | `frontend/src/styles/fresh-finish-polish.css:1011` `.fresh-admin-subject-browser` · `grid-template-columns` |
| `frontend/src/styles/fresh-interface.css:855` `.fresh-admin-subject-browser` · `gap` | `frontend/src/styles/fresh-finish-polish.css:1011` `.fresh-admin-subject-browser` · `gap` |
| `frontend/src/styles/fresh-interface.css:856` `.fresh-unit-admin-list` · `gap` | `frontend/src/styles/fresh-finish-polish.css:1017` `.fresh-unit-admin-list` · `gap` |
| `frontend/src/styles/fresh-finish-polish.css:729` `.fresh-unit-admin-heading` · `margin-bottom` | `frontend/src/styles/fresh-finish-polish.css:1029` `.fresh-unit-admin-heading` · `margin-bottom` |
| `frontend/src/styles/fresh-finish-polish.css:744` `.fresh-unit-admin-title > b` · `font-size` | `frontend/src/styles/fresh-finish-polish.css:1040` `.fresh-unit-admin-title > b` · `font-size` |
| `frontend/src/styles/fresh-finish-polish.css:759` `.fresh-topic-admin-list > .fresh-topic-admin-item` · `grid-template-columns` | `frontend/src/styles/fresh-finish-polish.css:1041` `.fresh-topic-admin-list > .fresh-topic-admin-item` · `grid-template-columns` |
| `frontend/src/styles/fresh-finish-polish.css:759` `.fresh-topic-admin-list > .fresh-topic-admin-item` · `gap` | `frontend/src/styles/fresh-finish-polish.css:1041` `.fresh-topic-admin-list > .fresh-topic-admin-item` · `gap` |
| `frontend/src/styles/fresh-finish-polish.css:759` `.fresh-topic-admin-list > .fresh-topic-admin-item` · `padding` | `frontend/src/styles/fresh-finish-polish.css:1041` `.fresh-topic-admin-list > .fresh-topic-admin-item` · `padding` |
| `frontend/src/styles/fresh-finish-polish.css:759` `.fresh-topic-admin-list > .fresh-topic-admin-item` · `font-size` | `frontend/src/styles/fresh-finish-polish.css:1041` `.fresh-topic-admin-list > .fresh-topic-admin-item` · `font-size` |
| `frontend/src/styles/fresh-finish-polish.css:774` `.fresh-topic-admin-item > b` · `font-size` | `frontend/src/styles/fresh-finish-polish.css:1047` `.fresh-topic-admin-item > b` · `font-size` |
| `frontend/src/styles/fresh-finish-polish.css:791` `.fresh-curriculum-mutation-form` · `gap` | `frontend/src/styles/fresh-finish-polish.css:1057` `.fresh-curriculum-mutation-form` · `gap` |
| `frontend/src/styles/fresh-finish-polish.css:791` `.fresh-curriculum-mutation-form` · `padding` | `frontend/src/styles/fresh-finish-polish.css:1057` `.fresh-curriculum-mutation-form` · `padding` |
| `frontend/src/styles/fresh-finish-polish.css:791` `.fresh-curriculum-mutation-form` · `border-radius` | `frontend/src/styles/fresh-finish-polish.css:1057` `.fresh-curriculum-mutation-form` · `border-radius` |
| `frontend/src/styles/fresh-finish-polish.css:791` `.fresh-curriculum-mutation-form` · `background` | `frontend/src/styles/fresh-finish-polish.css:1057` `.fresh-curriculum-mutation-form` · `background` |
| `frontend/src/styles/fresh-finish-polish.css:670` `.fresh-admin-record.fresh-admin-record-compact` · `grid-template-columns` | `frontend/src/styles/fresh-finish-polish.css:1090` `.fresh-admin-record.fresh-admin-record-compact` · `grid-template-columns` |
| `frontend/src/styles/fresh-finish-polish.css:670` `.fresh-admin-record.fresh-admin-record-compact` · `gap` | `frontend/src/styles/fresh-finish-polish.css:1090` `.fresh-admin-record.fresh-admin-record-compact` · `gap` |
| `frontend/src/styles/fresh-finish-polish.css:670` `.fresh-admin-record.fresh-admin-record-compact` · `align-items` | `frontend/src/styles/fresh-finish-polish.css:1090` `.fresh-admin-record.fresh-admin-record-compact` · `align-items` |
| `frontend/src/styles/fresh-interface.css:521` `.fresh-question-editor` · `gap` | `frontend/src/styles/fresh-finish-polish.css:1101` `.fresh-question-editor` · `gap` |
| `frontend/src/styles/fresh-finish-polish.css:1137` `.fresh-question-properties-panel` · `background` | `frontend/src/styles/fresh-finish-polish.css:1151` `.fresh-question-properties-panel` · `background` |
| `frontend/src/styles/fresh-finish-polish.css:1137` `.fresh-question-metadata-panel` · `background` | `frontend/src/styles/fresh-finish-polish.css:1153` `.fresh-question-metadata-panel` · `background` |
| `frontend/src/styles/fresh-finish-polish.css:918` `.fresh-question-step` · `background` | `frontend/src/styles/fresh-finish-polish.css:1157` `.fresh-question-step` · `background` |
| `frontend/src/styles/fresh-interface.css:595` `.fresh-admin-layout` · `grid-template-columns` | `frontend/src/styles/fresh-finish-polish.css:1181` `.fresh-admin-layout` · `grid-template-columns` |
| `frontend/src/styles/fresh-interface.css:658` `.fresh-admin-layout` · `grid-template-columns` | `frontend/src/styles/fresh-finish-polish.css:1184` `.fresh-admin-layout` · `grid-template-columns` |
| `frontend/src/styles/fresh-finish-polish.css:821` `.fresh-admin-record.fresh-admin-record-compact` · `grid-template-columns` | `frontend/src/styles/fresh-finish-polish.css:1226` `.fresh-admin-record.fresh-admin-record-compact` · `grid-template-columns` |
| `frontend/src/styles/fresh-interface.css:634` `.fresh-question-workspace` · `grid-template-columns` | `frontend/src/styles/fresh-finish-polish.css:1270` `.fresh-question-workspace` · `grid-template-columns` |
| `frontend/src/styles/fresh-interface.css:637` `.fresh-topic-index` · `display` | `frontend/src/styles/fresh-finish-polish.css:1271` `.fresh-topic-index` · `display` |
| `frontend/src/styles/fresh-interface.css:637` `.fresh-topic-index` · `gap` | `frontend/src/styles/fresh-finish-polish.css:1271` `.fresh-topic-index` · `gap` |
| `frontend/src/styles/fresh-interface.css:637` `.fresh-topic-index` · `max-height` | `frontend/src/styles/fresh-finish-polish.css:1271` `.fresh-topic-index` · `max-height` |
| `frontend/src/styles/fresh-interface.css:637` `.fresh-topic-index` · `padding` | `frontend/src/styles/fresh-finish-polish.css:1271` `.fresh-topic-index` · `padding` |
| `frontend/src/styles/fresh-interface.css:637` `.fresh-topic-index` · `overflow-x` | `frontend/src/styles/fresh-finish-polish.css:1271` `.fresh-topic-index` · `overflow-x` |
| `frontend/src/styles/fresh-interface.css:638` `.fresh-topic-index > button` · `flex` | `frontend/src/styles/fresh-finish-polish.css:1280` `.fresh-topic-index > button` · `flex` |
| `frontend/src/styles/fresh-finish-polish.css:1227` `.fresh-question-topic-row` · `padding` | `frontend/src/styles/fresh-finish-polish.css:1311` `.fresh-question-topic-row` · `padding` |
| `frontend/src/styles/fresh-finish-polish.css:1233` `.fresh-question-prompt-panel` · `padding` | `frontend/src/styles/fresh-finish-polish.css:1313` `.fresh-question-prompt-panel` · `padding` |
| `frontend/src/styles/fresh-finish-polish.css:1233` `.fresh-question-properties-panel` · `padding` | `frontend/src/styles/fresh-finish-polish.css:1313` `.fresh-question-properties-panel` · `padding` |
| `frontend/src/styles/fresh-finish-polish.css:1233` `.fresh-question-metadata-panel` · `padding` | `frontend/src/styles/fresh-finish-polish.css:1313` `.fresh-question-metadata-panel` · `padding` |
| `frontend/src/styles/fresh-finish-polish.css:1233` `.fresh-question-answer-panel` · `padding` | `frontend/src/styles/fresh-finish-polish.css:1313` `.fresh-question-answer-panel` · `padding` |
| `frontend/src/styles/fresh-finish-polish.css:830` `.fresh-admin-form.five-col` · `grid-template-columns` | `frontend/src/styles/fresh-finish-polish.css:1318` `.fresh-admin-form.five-col` · `grid-template-columns` |
| `frontend/src/styles/fresh-interface.css:840` `.fresh-user-record` · `display` | `frontend/src/styles/fresh-finish-polish.css:1330` `.fresh-user-record` · `display` |
| `frontend/src/styles/fresh-finish-polish.css:247` `.fresh-user-record` · `min-width` | `frontend/src/styles/fresh-finish-polish.css:1330` `.fresh-user-record` · `min-width` |
| `frontend/src/styles/fresh-interface.css:1207` `.fresh-user-record` · `padding` | `frontend/src/styles/fresh-finish-polish.css:1330` `.fresh-user-record` · `padding` |
| `frontend/src/styles/fresh-interface.css:842` `.fresh-user-record-body` · `display` | `frontend/src/styles/fresh-finish-polish.css:1391` `.fresh-user-record-body` · `display` |
| `frontend/src/styles/fresh-interface.css:842` `.fresh-user-record-body` · `gap` | `frontend/src/styles/fresh-finish-polish.css:1391` `.fresh-user-record-body` · `gap` |
| `frontend/src/styles/fresh-interface.css:842` `.fresh-user-record-body` · `min-width` | `frontend/src/styles/fresh-finish-polish.css:1391` `.fresh-user-record-body` · `min-width` |
| `frontend/src/styles/fresh-finish-polish.css:1227` `.fresh-question-topic-row` · `grid-template-columns` | `frontend/src/styles/fresh-finish-polish.css:1500` `.fresh-question-topic-row` · `grid-template-columns` |
| `frontend/src/styles/fresh-finish-polish.css:1569` `.fresh-question-catalogue-prompt` · `font-size` | `frontend/src/styles/fresh-finish-polish.css:1661` `.fresh-question-catalogue-prompt` · `font-size` |
| `frontend/src/styles/fresh-finish-polish.css:1569` `.fresh-question-catalogue-prompt` · `line-height` | `frontend/src/styles/fresh-finish-polish.css:1661` `.fresh-question-catalogue-prompt` · `line-height` |
| `frontend/src/styles/fresh-finish-polish.css:2161` `.fresh-import-warning` · `background` | `frontend/src/styles/fresh-finish-polish.css:2177` `.fresh-import-warning` · `background` |
| `frontend/src/styles/fresh-finish-polish.css:2161` `.fresh-import-topic-error` · `color` | `frontend/src/styles/fresh-finish-polish.css:2214` `.fresh-import-topic-error` · `color` |
| `frontend/src/styles/fresh-interface.css:141` `.fresh-topbar` · `min-height` | `frontend/src/styles/fresh-finish-polish.css:2228` `.fresh-topbar` · `min-height` |
| `frontend/src/styles/fresh-interface.css:143` `.fresh-breadcrumb` · `gap` | `frontend/src/styles/fresh-finish-polish.css:2233` `.fresh-breadcrumb` · `gap` |
| `frontend/src/styles/fresh-interface.css:143` `.fresh-breadcrumb` · `letter-spacing` | `frontend/src/styles/fresh-finish-polish.css:2233` `.fresh-breadcrumb` · `letter-spacing` |
| `frontend/src/styles/fresh-interface.css:144` `.fresh-breadcrumb b` · `font-size` | `frontend/src/styles/fresh-finish-polish.css:2246` `.fresh-breadcrumb b` · `font-size` |
| `frontend/src/styles/fresh-interface.css:232` `.fresh-metric` · `min-height` | `frontend/src/styles/fresh-finish-polish.css:2377` `.fresh-metric` · `min-height` |
| `frontend/src/styles/fresh-interface.css:232` `.fresh-metric` · `padding` | `frontend/src/styles/fresh-finish-polish.css:2377` `.fresh-metric` · `padding` |
| `frontend/src/styles/fresh-interface.css:232` `.fresh-metric` · `border-radius` | `frontend/src/styles/fresh-finish-polish.css:2377` `.fresh-metric` · `border-radius` |
| `frontend/src/styles/fresh-interface.css:238` `.fresh-metric strong` · `margin-top` | `frontend/src/styles/fresh-finish-polish.css:2399` `.fresh-metric strong` · `margin-top` |
| `frontend/src/styles/fresh-finish-polish.css:201` `.fresh-topic-index > button` · `transition` | `frontend/src/styles/fresh-finish-polish.css:2411` `.fresh-topic-index > button` · `transition` |
| `frontend/src/styles/fresh-finish-polish.css:201` `.fresh-unit-topics > button` · `transition` | `frontend/src/styles/fresh-finish-polish.css:2411` `.fresh-unit-topics > button` · `transition` |
| `frontend/src/styles/fresh-finish-polish.css:166` `.fresh-search-results section button` · `transition` | `frontend/src/styles/fresh-finish-polish.css:2411` `.fresh-search-results section button` · `transition` |
| `frontend/src/styles/fresh-finish-polish.css:201` `.fresh-course-row` · `transition` | `frontend/src/styles/fresh-finish-polish.css:2411` `.fresh-course-row` · `transition` |
| `frontend/src/styles/fresh-finish-polish.css:201` `.fresh-topic-signal` · `transition` | `frontend/src/styles/fresh-finish-polish.css:2411` `.fresh-topic-signal` · `transition` |
| `frontend/src/styles/fresh-interface.css:1132` `.fresh-question-entry` · `background` | `frontend/src/styles/fresh-finish-polish.css:2419` `.fresh-question-entry` · `background` |
| `frontend/src/styles/fresh-interface.css:1132` `.fresh-question-entry` · `box-shadow` | `frontend/src/styles/fresh-finish-polish.css:2419` `.fresh-question-entry` · `box-shadow` |
| `frontend/src/styles/fresh-interface.css:1144` `.fresh-question-entry-index` · `align-self` | `frontend/src/styles/fresh-finish-polish.css:2424` `.fresh-question-entry-index` · `align-self` |
| `frontend/src/styles/fresh-interface.css:1144` `.fresh-question-entry-index` · `padding` | `frontend/src/styles/fresh-finish-polish.css:2424` `.fresh-question-entry-index` · `padding` |
| `frontend/src/styles/fresh-interface.css:901` `.fresh-study-task` · `background` | `frontend/src/styles/fresh-finish-polish.css:2432` `.fresh-study-task` · `background` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-field input` · `border-radius` | `frontend/src/styles/fresh-finish-polish.css:2447` `.fresh-field input` · `border-radius` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-field select` · `border-radius` | `frontend/src/styles/fresh-finish-polish.css:2447` `.fresh-field select` · `border-radius` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-field textarea` · `border-radius` | `frontend/src/styles/fresh-finish-polish.css:2447` `.fresh-field textarea` · `border-radius` |
| `frontend/src/styles/fresh-interface.css:320` `.fresh-select-field select` · `border-radius` | `frontend/src/styles/fresh-finish-polish.css:2447` `.fresh-select-field select` · `border-radius` |
| `frontend/src/styles/fresh-interface.css:342` `.fresh-inline-select select` · `border-radius` | `frontend/src/styles/fresh-finish-polish.css:2447` `.fresh-inline-select select` · `border-radius` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-search input` · `border-radius` | `frontend/src/styles/fresh-finish-polish.css:2447` `.fresh-search input` · `border-radius` |
| `frontend/src/styles/fresh-interface.css:249` `.fresh-search select` · `border-radius` | `frontend/src/styles/fresh-finish-polish.css:2447` `.fresh-search select` · `border-radius` |
| `frontend/src/styles/fresh-interface.css:210` `.fresh-action-solid` · `box-shadow` | `frontend/src/styles/fresh-finish-polish.css:2464` `.fresh-action-solid` · `box-shadow` |
| `frontend/src/styles/fresh-interface.css:602` `.fresh-topbar` · `min-height` | `frontend/src/styles/fresh-finish-polish.css:2511` `.fresh-topbar` · `min-height` |
| `frontend/src/styles/fresh-interface.css:627` `.fresh-metric` · `min-height` | `frontend/src/styles/fresh-finish-polish.css:2546` `.fresh-metric` · `min-height` |
| `frontend/src/styles/fresh-interface.css:627` `.fresh-metric` · `padding` | `frontend/src/styles/fresh-finish-polish.css:2546` `.fresh-metric` · `padding` |
| `frontend/src/styles/fresh-finish-polish.css:2377` `.fresh-metric` · `transition` | `frontend/src/styles/fresh-motion-system.css:352` `.fresh-metric` · `transition` |
| `frontend/src/styles/fresh-interface.css:1226` `.fresh-platform-workstream` · `transition` | `frontend/src/styles/fresh-motion-system.css:352` `.fresh-platform-workstream` · `transition` |
| `frontend/src/styles/fresh-finish-polish.css:53` `.fresh-action` · `transition` | `frontend/src/styles/fresh-motion-system.css:365` `.fresh-action` · `transition` |
| `frontend/src/styles/fresh-interface.css:103` `.fresh-nav-item` · `transition` | `frontend/src/styles/fresh-motion-system.css:365` `.fresh-nav-item` · `transition` |
| `frontend/src/styles/fresh-finish-polish.css:2411` `.fresh-topic-index > button` · `transition` | `frontend/src/styles/fresh-motion-system.css:365` `.fresh-topic-index > button` · `transition` |
| `frontend/src/styles/fresh-finish-polish.css:2411` `.fresh-unit-topics > button` · `transition` | `frontend/src/styles/fresh-motion-system.css:365` `.fresh-unit-topics > button` · `transition` |
| `frontend/src/styles/fresh-finish-polish.css:2411` `.fresh-course-row` · `transition` | `frontend/src/styles/fresh-motion-system.css:365` `.fresh-course-row` · `transition` |
| `frontend/src/styles/fresh-finish-polish.css:2411` `.fresh-topic-signal` · `transition` | `frontend/src/styles/fresh-motion-system.css:365` `.fresh-topic-signal` · `transition` |
| `frontend/src/styles/fresh-finish-polish.css:2472` `.fresh-metric:hover` · `transform` | `frontend/src/styles/fresh-motion-system.css:379` `.fresh-metric:hover` · `transform` |
| `frontend/src/styles/fresh-finish-polish.css:2472` `.fresh-metric:hover` · `box-shadow` | `frontend/src/styles/fresh-motion-system.css:379` `.fresh-metric:hover` · `box-shadow` |
| `frontend/src/styles/fresh-finish-polish.css:2472` `.fresh-metric:hover` · `border-color` | `frontend/src/styles/fresh-motion-system.css:379` `.fresh-metric:hover` · `border-color` |
| `frontend/src/styles/fresh-finish-polish.css:2488` `.fresh-topic-index > button:hover` · `transform` | `frontend/src/styles/fresh-motion-system.css:390` `.fresh-topic-index > button:hover` · `transform` |
| `frontend/src/styles/fresh-finish-polish.css:2488` `.fresh-unit-topics > button:hover` · `transform` | `frontend/src/styles/fresh-motion-system.css:390` `.fresh-unit-topics > button:hover` · `transform` |
| `frontend/src/styles/fresh-finish-polish.css:62` `.fresh-action:active:not(:disabled)` · `transform` | `frontend/src/styles/fresh-motion-system.css:402` `.fresh-action:active:not(:disabled)` · `transform` |
| `frontend/src/styles/fresh-finish-polish.css:62` `.fresh-round-icon:active` · `transform` | `frontend/src/styles/fresh-motion-system.css:402` `.fresh-round-icon:active` · `transform` |
| `frontend/src/styles/fresh-motion-system.css:85` `.fresh-question-editor` · `animation` | `frontend/src/styles/fresh-motion-system.css:412` `.fresh-question-editor` · `animation` |
| `frontend/src/styles/fresh-motion-system.css:99` `.fresh-csv-disclosure[open] .fresh-csv-form` · `transform-origin` | `frontend/src/styles/fresh-motion-system.css:412` `.fresh-csv-disclosure[open] .fresh-csv-form` · `transform-origin` |
| `frontend/src/styles/fresh-motion-system.css:99` `.fresh-csv-disclosure[open] .fresh-csv-form` · `animation` | `frontend/src/styles/fresh-motion-system.css:412` `.fresh-csv-disclosure[open] .fresh-csv-form` · `animation` |
| `frontend/src/styles/fresh-motion-system.css:85` `.fresh-candidate-form` · `animation` | `frontend/src/styles/fresh-motion-system.css:412` `.fresh-candidate-form` · `animation` |
| `frontend/src/styles/fresh-motion-system.css:85` `.fresh-ai-result` · `animation` | `frontend/src/styles/fresh-motion-system.css:412` `.fresh-ai-result` · `animation` |
| `frontend/src/styles/fresh-motion-system.css:85` `.fresh-topic-picker-results` · `animation` | `frontend/src/styles/fresh-motion-system.css:412` `.fresh-topic-picker-results` · `animation` |
| `frontend/src/styles/fresh-motion-system.css:85` `.fresh-message` · `animation` | `frontend/src/styles/fresh-motion-system.css:421` `.fresh-message` · `animation` |
| `frontend/src/styles/fresh-motion-system.css:179` `.fresh-progress span` · `transition-duration` | `frontend/src/styles/fresh-motion-system.css:426` `.fresh-progress span` · `transition-duration` |
| `frontend/src/styles/fresh-motion-system.css:179` `.fresh-ring` · `transition-duration` | `frontend/src/styles/fresh-motion-system.css:426` `.fresh-ring` · `transition-duration` |
| `frontend/src/styles/fresh-motion-system.css:85` `.fresh-answer-reveal` · `animation` | `frontend/src/styles/fresh-motion-system.css:524` `.fresh-answer-reveal` · `animation` |
| `frontend/src/styles/fresh-interface.css:682` `.fresh-app-shell *` · `scroll-behavior !important` | `frontend/src/styles/fresh-motion-system.css:611` `.fresh-app-shell *` · `scroll-behavior !important` |
| `frontend/src/styles/fresh-interface.css:682` `.fresh-app-shell *` · `transition-duration !important` | `frontend/src/styles/fresh-motion-system.css:611` `.fresh-app-shell *` · `transition-duration !important` |
| `frontend/src/styles/fresh-interface.css:682` `.fresh-app-shell *` · `animation-duration !important` | `frontend/src/styles/fresh-motion-system.css:611` `.fresh-app-shell *` · `animation-duration !important` |
| `frontend/src/styles/fresh-interface.css:682` `.fresh-app-shell *` · `animation-iteration-count !important` | `frontend/src/styles/fresh-motion-system.css:611` `.fresh-app-shell *` · `animation-iteration-count !important` |
| `frontend/src/styles/fresh-interface.css:682` `.fresh-app-shell *::before` · `scroll-behavior !important` | `frontend/src/styles/fresh-motion-system.css:611` `.fresh-app-shell *::before` · `scroll-behavior !important` |
| `frontend/src/styles/fresh-interface.css:682` `.fresh-app-shell *::before` · `transition-duration !important` | `frontend/src/styles/fresh-motion-system.css:611` `.fresh-app-shell *::before` · `transition-duration !important` |
| `frontend/src/styles/fresh-interface.css:682` `.fresh-app-shell *::before` · `animation-duration !important` | `frontend/src/styles/fresh-motion-system.css:611` `.fresh-app-shell *::before` · `animation-duration !important` |
| `frontend/src/styles/fresh-interface.css:682` `.fresh-app-shell *::before` · `animation-iteration-count !important` | `frontend/src/styles/fresh-motion-system.css:611` `.fresh-app-shell *::before` · `animation-iteration-count !important` |
| `frontend/src/styles/fresh-interface.css:682` `.fresh-app-shell *::after` · `scroll-behavior !important` | `frontend/src/styles/fresh-motion-system.css:611` `.fresh-app-shell *::after` · `scroll-behavior !important` |
| `frontend/src/styles/fresh-interface.css:682` `.fresh-app-shell *::after` · `transition-duration !important` | `frontend/src/styles/fresh-motion-system.css:611` `.fresh-app-shell *::after` · `transition-duration !important` |
| `frontend/src/styles/fresh-interface.css:682` `.fresh-app-shell *::after` · `animation-duration !important` | `frontend/src/styles/fresh-motion-system.css:611` `.fresh-app-shell *::after` · `animation-duration !important` |
| `frontend/src/styles/fresh-interface.css:682` `.fresh-app-shell *::after` · `animation-iteration-count !important` | `frontend/src/styles/fresh-motion-system.css:611` `.fresh-app-shell *::after` · `animation-iteration-count !important` |
| `frontend/src/styles/fresh-entry-experience.css:225` `.fresh-auth-frame *` · `scroll-behavior !important` | `frontend/src/styles/fresh-motion-system.css:611` `.fresh-auth-frame *` · `scroll-behavior !important` |
| `frontend/src/styles/fresh-entry-experience.css:225` `.fresh-auth-frame *` · `transition-duration !important` | `frontend/src/styles/fresh-motion-system.css:611` `.fresh-auth-frame *` · `transition-duration !important` |
| `frontend/src/styles/fresh-entry-experience.css:225` `.fresh-auth-frame *` · `animation-duration !important` | `frontend/src/styles/fresh-motion-system.css:611` `.fresh-auth-frame *` · `animation-duration !important` |
| `frontend/src/styles/fresh-entry-experience.css:225` `.fresh-auth-frame *` · `animation-iteration-count !important` | `frontend/src/styles/fresh-motion-system.css:611` `.fresh-auth-frame *` · `animation-iteration-count !important` |
| `frontend/src/styles/fresh-entry-experience.css:225` `.fresh-onboarding-frame *` · `scroll-behavior !important` | `frontend/src/styles/fresh-motion-system.css:611` `.fresh-onboarding-frame *` · `scroll-behavior !important` |
| `frontend/src/styles/fresh-entry-experience.css:225` `.fresh-onboarding-frame *` · `transition-duration !important` | `frontend/src/styles/fresh-motion-system.css:611` `.fresh-onboarding-frame *` · `transition-duration !important` |
| `frontend/src/styles/fresh-entry-experience.css:225` `.fresh-onboarding-frame *` · `animation-duration !important` | `frontend/src/styles/fresh-motion-system.css:611` `.fresh-onboarding-frame *` · `animation-duration !important` |
| `frontend/src/styles/fresh-entry-experience.css:225` `.fresh-onboarding-frame *` · `animation-iteration-count !important` | `frontend/src/styles/fresh-motion-system.css:611` `.fresh-onboarding-frame *` · `animation-iteration-count !important` |
| `frontend/src/styles/fresh-motion-system.css:537` `.fresh-answer-reveal` · `animation !important` | `frontend/src/styles/fresh-motion-system.css:629` `.fresh-answer-reveal` · `animation !important` |

