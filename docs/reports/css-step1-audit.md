# CSS Step 1 audit

Generated 2026-10-12T03:03:03.553Z. Safe cleanup candidates were applied to source CSS.

## Method and limits

- CSS is expanded from `main.jsx` stylesheet order (`index.css`, then `App.jsx` imports `app.css` and `tokens.css`), recursively following local `@import` order (29 imported file occurrences).
- Source references are collected conservatively from all identifiers in frontend JS/JSX and `index.html`, not only class literals. 9 potential dynamic class prefixes and 43 non-literal `className` expressions were found; selectors depending on detected prefixes are excluded from unused candidates.
- Candidates contain only selectors with at least one class, no referenced class token, and no ID/root/nesting/escape syntax. This can still miss runtime-generated classes, server markup, or selectors injected by third-party code; verify each candidate before applying it.
- Exact duplicate rules require the same selector, enclosing at-rules, and declarations in the same order. Only these full-block duplicates are eligible for cleanup. Same-property overrides are reported for review, not removed, because fallbacks and shorthand interactions can be intentional.

## Commands

- `npm run audit:css` writes this report without changing source CSS.
- `npm run audit:css -- --write-preview` writes candidate CSS copies and a review patch.
- `npm run audit:css -- --apply` applies the conservative unused-selector and exact-duplicate cleanup.

## Summary

- CSS file occurrences: 29
- Candidate unused selectors: 70
- Exact duplicate rule occurrences: 37
- Same-selector/same-property declarations superseded later in an identical conditional context: 535
- Dynamic expressions requiring manual review: 43

## Candidate selectors

| File | Line | Import context | Selector |
| --- | ---: | --- | --- |
| `frontend/src/styles/base.css` | 179 | global | `.notification-toggle i` |
| `frontend/src/styles/base.css` | 278 | global | `.btn-yellow` |
| `frontend/src/styles/feature-auth-layout.css` | 137 | @media (min-width: 1024px) | `.secondary-label` |
| `frontend/src/styles/feature-auth-layout.css` | 195 | @media (min-width: 1024px) | `.sidebar-spacer` |
| `frontend/src/styles/feature-auth-layout.css` | 245 | @media (min-width: 1024px) | `.sidebar-note` |
| `frontend/src/styles/feature-onboarding-layout.css` | 149 | global | `.divider-line` |
| `frontend/src/styles/feature-navigation-layout.css` | 18 | global | `.alert-info` |
| `frontend/src/styles/feature-ui-foundation.css` | 60 | global | `.subject-progress-percent` |
| `frontend/src/styles/feature-ui-foundation.css` | 86 | global | `.btn-ghost` |
| `frontend/src/styles/feature-ui-foundation.css` | 90 | global | `.btn-outline` |
| `frontend/src/styles/feature-component-compat.css` | 130 | global | `.alert-info` |
| `frontend/src/styles/feature-component-compat.css` | 139 | global | `.ai-task-panel` |
| `frontend/src/styles/feature-component-compat.css` | 150 | global | `.progress-bar` |
| `frontend/src/styles/feature-component-compat.css` | 154 | global | `.frequency-card` |
| `frontend/src/styles/feature-component-compat.css` | 157 | global | `.question-row` |
| `frontend/src/styles/feature-component-compat.css` | 157 | global | `.bookmark-row` |
| `frontend/src/styles/feature-component-compat.css` | 157 | global | `.candidate-card` |
| `frontend/src/styles/feature-component-compat.css` | 169 | global | `.question-statement` |
| `frontend/src/styles/feature-component-compat.css` | 169 | global | `.candidate-text` |
| `frontend/src/styles/feature-component-compat.css` | 199 | global | `.ai-answer` |
| `frontend/src/styles/feature-component-compat.css` | 203 | global | `.import-dropzone` |
| `frontend/src/styles/feature-component-compat.css` | 272 | global | `.btn-ghost` |
| `frontend/src/styles/feature-component-compat.css` | 276 | global | `.btn-outline` |
| `frontend/src/styles/feature-component-compat.css` | 435 | global | `.question-options` |
| `frontend/src/styles/shell.css` | 239 | global | `.sidebar-note` |
| `frontend/src/styles/shell.css` | 372 | global | `.notification-toggle i` |
| `frontend/src/styles/shell.css` | 427 | global | `.alert-info` |
| `frontend/src/styles/theme-foundation.css` | 2 | global | `.deadline-panel` |
| `frontend/src/styles/theme-foundation.css` | 68 | @media (max-width: 1023px) | `.notification-toggle` |
| `frontend/src/styles/theme-foundation.css` | 94 | @media (max-width: 540px) | `.theme-toggle` |
| `frontend/src/styles/theme-foundation.css` | 318 | global | `.ui-select` |
| `frontend/src/styles/theme-auth.css` | 90 | global | `.auth-art-card` |
| `frontend/src/styles/theme-auth.css` | 100 | global | `.auth-art-card-top` |
| `frontend/src/styles/theme-auth.css` | 100 | global | `.auth-art-card-top span` |
| `frontend/src/styles/theme-auth.css` | 100 | global | `.auth-art-card-bottom` |
| `frontend/src/styles/theme-auth.css` | 100 | global | `.auth-art-card-bottom > span` |
| `frontend/src/styles/theme-auth.css` | 107 | global | `.auth-art-card-top` |
| `frontend/src/styles/theme-auth.css` | 107 | global | `.auth-art-card-bottom` |
| `frontend/src/styles/theme-auth.css` | 112 | global | `.auth-art-card-top span` |
| `frontend/src/styles/theme-auth.css` | 119 | global | `.auth-art-card-top > i` |
| `frontend/src/styles/theme-auth.css` | 119 | global | `.auth-art-card-bottom > small` |
| `frontend/src/styles/theme-auth.css` | 125 | global | `.auth-art-card > strong` |
| `frontend/src/styles/theme-auth.css` | 131 | global | `.auth-art-progress` |
| `frontend/src/styles/theme-auth.css` | 138 | global | `.auth-art-progress i` |
| `frontend/src/styles/theme-auth.css` | 145 | global | `.auth-art-card-bottom > span` |
| `frontend/src/styles/theme-auth.css` | 151 | global | `.auth-art-check` |
| `frontend/src/styles/theme-onboarding.css` | 208 | @media (min-width: 900px) | `.onboarding-content-inner` |
| `frontend/src/styles/theme-shell.css` | 468 | global | `.ui-select` |
| `frontend/src/styles/theme-dashboard.css` | 55 | global | `.ad-date-line` |
| `frontend/src/styles/theme-dashboard.css` | 89 | global | `.ad-overall-progress` |
| `frontend/src/styles/theme-dashboard.css` | 102 | global | `.ad-progress-topline` |
| `frontend/src/styles/theme-dashboard.css` | 111 | global | `.ad-progress-value` |
| `frontend/src/styles/theme-dashboard.css` | 121 | global | `.ad-progress-value span` |
| `frontend/src/styles/theme-dashboard.css` | 126 | global | `.ad-progress-track` |
| `frontend/src/styles/theme-dashboard.css` | 135 | global | `.ad-progress-track span` |
| `frontend/src/styles/theme-dashboard.css` | 142 | global | `.ad-overall-progress p` |
| `frontend/src/styles/theme-dashboard.css` | 151 | global | `.ad-progress-orbit` |
| `frontend/src/styles/theme-page-polish.css` | 128 | @media (max-width: 900px) | `.ad-overall-progress` |
| `frontend/src/styles/theme-page-polish.css` | 158 | @media (max-width: 600px) | `.ad-overall-progress` |
| `frontend/src/styles/theme-page-polish.css` | 163 | @media (max-width: 600px) | `.ad-progress-value` |
| `frontend/src/styles/page-syllabus.css` | 351 | global | `.progress-summary` |
| `frontend/src/styles/page-syllabus.css` | 360 | global | `.progress-summary > div:first-child` |
| `frontend/src/styles/page-syllabus.css` | 368 | global | `.progress-summary b` |
| `frontend/src/styles/page-syllabus.css` | 691 | global | `.topic-row-wrap` |
| `frontend/src/styles/page-syllabus.css` | 699 | global | `.topic-row-wrap .topic-row` |
| `frontend/src/styles/page-syllabus.css` | 716 | global | `.topic-row:hover` |
| `frontend/src/styles/page-syllabus.css` | 855 | @media (max-width: 540px) | `.progress-summary > div:first-child` |
| `frontend/src/styles/page-syllabus.css` | 860 | @media (max-width: 540px) | `.topic-row-wrap` |
| `frontend/src/styles/page-syllabus.css` | 863 | @media (max-width: 540px) | `.topic-row-wrap .topic-row` |
| `frontend/src/styles/theme-question-bank.css` | 494 | global | `.admin-section-anchor` |

## Dynamic class usage to review

- `className`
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
- `index === activeTopicIndex ? "active" : ""`
- `adminSection === id ? "active" : ""`
- `task === value ? "ai-task active" : "ai-task"`
- `announcementScope === scope ? "active" : ""`
- `notificationFilter === "unread" ? "active" : ""`
- `notificationFilter === "all" ? "active" : ""`
- `slide === index ? "active" : ""`
- `overdueCount ? "has-overdue" : ""`
- `activeFilter === id ? "active" : ""`
- `item.done ? "round-check checked" : "round-check"`
- `category === "pyq" ? "active" : ""`
- `category === "practice" ? "active" : ""`

## Exact duplicate blocks

| First definition | Later definition |
| --- | --- |
| `frontend/src/index.css:47` | `frontend/src/styles/feature-ui-foundation.css:76` |
| `frontend/src/styles/feature-ui-foundation.css:49` | `frontend/src/styles/feature-component-compat.css:80` |
| `frontend/src/styles/feature-ui-foundation.css:99` | `frontend/src/styles/feature-component-compat.css:257` |
| `frontend/src/styles/feature-ui-foundation.css:104` | `frontend/src/styles/feature-component-compat.css:262` |
| `frontend/src/styles/feature-ui-foundation.css:109` | `frontend/src/styles/feature-component-compat.css:267` |
| `frontend/src/styles/feature-ui-foundation.css:86` | `frontend/src/styles/feature-component-compat.css:272` |
| `frontend/src/styles/feature-ui-foundation.css:90` | `frontend/src/styles/feature-component-compat.css:276` |
| `frontend/src/index.css:47` | `frontend/src/styles/feature-component-compat.css:392` |
| `frontend/src/styles/feature-ui-foundation.css:131` | `frontend/src/styles/primitives.css:121` |
| `frontend/src/styles/feature-component-compat.css:318` | `frontend/src/styles/primitives.css:149` |
| `frontend/src/styles/feature-component-compat.css:326` | `frontend/src/styles/primitives.css:158` |
| `frontend/src/styles/feature-component-compat.css:334` | `frontend/src/styles/primitives.css:166` |
| `frontend/src/styles/feature-component-compat.css:350` | `frontend/src/styles/primitives.css:224` |
| `frontend/src/styles/feature-component-compat.css:166` | `frontend/src/styles/theme-foundation.css:44` |
| `frontend/src/styles/feature-component-compat.css:11` | `frontend/src/styles/theme-shell.css:3` |
| `frontend/src/styles/theme-deadlines.css:449` | `frontend/src/styles/theme-deadlines.css:453` |
| `frontend/src/styles/theme-deadlines.css:341` | `frontend/src/styles/theme-deadlines.css:457` |
| `frontend/src/styles/theme-deadlines.css:356` | `frontend/src/styles/theme-deadlines.css:460` |
| `frontend/src/styles/theme-deadlines.css:366` | `frontend/src/styles/theme-deadlines.css:470` |
| `frontend/src/styles/theme-deadlines.css:369` | `frontend/src/styles/theme-deadlines.css:473` |
| `frontend/src/styles/theme-deadlines.css:373` | `frontend/src/styles/theme-deadlines.css:477` |
| `frontend/src/styles/theme-deadlines.css:379` | `frontend/src/styles/theme-deadlines.css:483` |
| `frontend/src/styles/theme-deadlines.css:382` | `frontend/src/styles/theme-deadlines.css:486` |
| `frontend/src/styles/theme-deadlines.css:390` | `frontend/src/styles/theme-deadlines.css:494` |
| `frontend/src/styles/theme-deadlines.css:395` | `frontend/src/styles/theme-deadlines.css:499` |
| `frontend/src/styles/theme-deadlines.css:400` | `frontend/src/styles/theme-deadlines.css:504` |
| `frontend/src/styles/theme-deadlines.css:406` | `frontend/src/styles/theme-deadlines.css:510` |
| `frontend/src/styles/theme-deadlines.css:410` | `frontend/src/styles/theme-deadlines.css:514` |
| `frontend/src/styles/theme-deadlines.css:413` | `frontend/src/styles/theme-deadlines.css:517` |
| `frontend/src/styles/theme-deadlines.css:418` | `frontend/src/styles/theme-deadlines.css:535` |
| `frontend/src/styles/theme-deadlines.css:422` | `frontend/src/styles/theme-deadlines.css:539` |
| `frontend/src/styles/theme-deadlines.css:426` | `frontend/src/styles/theme-deadlines.css:543` |
| `frontend/src/styles/theme-deadlines.css:434` | `frontend/src/styles/theme-deadlines.css:561` |
| `frontend/src/styles/theme-deadlines.css:442` | `frontend/src/styles/theme-deadlines.css:569` |
| `frontend/src/styles/theme-deadlines.css:446` | `frontend/src/styles/theme-deadlines.css:573` |
| `frontend/src/styles/theme-deadlines.css:353` | `frontend/src/styles/theme-deadlines.css:595` |
| `frontend/src/styles/page-pyqs.css:33` | `frontend/src/styles/page-pyqs.css:57` |

## Same-selector overridden declarations

| Earlier declaration | Later declaration |
| --- | --- |
| `frontend/src/index.css:30` `body` · `margin` | `frontend/src/styles/base.css:4` `body` · `margin` |
| `frontend/src/index.css:30` `body` · `min-width` | `frontend/src/styles/base.css:4` `body` · `min-width` |
| `frontend/src/styles/feature-study-tools-layout.css:2` `.form-grid` · `display` | `frontend/src/styles/feature-onboarding-layout.css:8` `.form-grid` · `display` |
| `frontend/src/styles/feature-study-tools-layout.css:2` `.form-grid` · `grid-template-columns` | `frontend/src/styles/feature-onboarding-layout.css:8` `.form-grid` · `grid-template-columns` |
| `frontend/src/styles/feature-study-tools-layout.css:2` `.form-grid` · `gap` | `frontend/src/styles/feature-onboarding-layout.css:8` `.form-grid` · `gap` |
| `frontend/src/styles/base.css:378` `.button-row` · `display` | `frontend/src/styles/feature-onboarding-layout.css:111` `.button-row` · `display` |
| `frontend/src/styles/base.css:378` `.button-row` · `flex-wrap` | `frontend/src/styles/feature-onboarding-layout.css:111` `.button-row` · `flex-wrap` |
| `frontend/src/styles/base.css:378` `.button-row` · `gap` | `frontend/src/styles/feature-onboarding-layout.css:111` `.button-row` · `gap` |
| `frontend/src/styles/base.css:19` `button:focus-visible` · `outline` | `frontend/src/styles/feature-ui-foundation.css:30` `button:focus-visible` · `outline` |
| `frontend/src/styles/base.css:19` `input:focus-visible` · `outline` | `frontend/src/styles/feature-ui-foundation.css:30` `input:focus-visible` · `outline` |
| `frontend/src/styles/base.css:19` `select:focus-visible` · `outline` | `frontend/src/styles/feature-ui-foundation.css:30` `select:focus-visible` · `outline` |
| `frontend/src/styles/base.css:19` `textarea:focus-visible` · `outline` | `frontend/src/styles/feature-ui-foundation.css:30` `textarea:focus-visible` · `outline` |
| `frontend/src/styles/base.css:315` `.panel` · `border-radius` | `frontend/src/styles/feature-ui-foundation.css:37` `.panel` · `border-radius` |
| `frontend/src/styles/base.css:315` `.panel` · `box-shadow` | `frontend/src/styles/feature-ui-foundation.css:37` `.panel` · `box-shadow` |
| `frontend/src/styles/base.css:255` `.btn` · `border-radius` | `frontend/src/styles/feature-ui-foundation.css:43` `.btn` · `border-radius` |
| `frontend/src/styles/base.css:255` `.btn` · `min-height` | `frontend/src/styles/feature-ui-foundation.css:43` `.btn` · `min-height` |
| `frontend/src/index.css:47` `*` · `scroll-behavior !important` | `frontend/src/styles/feature-ui-foundation.css:76` `*` · `scroll-behavior !important` |
| `frontend/src/index.css:47` `*` · `animation-duration !important` | `frontend/src/styles/feature-ui-foundation.css:76` `*` · `animation-duration !important` |
| `frontend/src/index.css:47` `*` · `animation-iteration-count !important` | `frontend/src/styles/feature-ui-foundation.css:76` `*` · `animation-iteration-count !important` |
| `frontend/src/index.css:47` `*` · `transition-duration !important` | `frontend/src/styles/feature-ui-foundation.css:76` `*` · `transition-duration !important` |
| `frontend/src/index.css:47` `*::before` · `scroll-behavior !important` | `frontend/src/styles/feature-ui-foundation.css:76` `*::before` · `scroll-behavior !important` |
| `frontend/src/index.css:47` `*::before` · `animation-duration !important` | `frontend/src/styles/feature-ui-foundation.css:76` `*::before` · `animation-duration !important` |
| `frontend/src/index.css:47` `*::before` · `animation-iteration-count !important` | `frontend/src/styles/feature-ui-foundation.css:76` `*::before` · `animation-iteration-count !important` |
| `frontend/src/index.css:47` `*::before` · `transition-duration !important` | `frontend/src/styles/feature-ui-foundation.css:76` `*::before` · `transition-duration !important` |
| `frontend/src/index.css:47` `*::after` · `scroll-behavior !important` | `frontend/src/styles/feature-ui-foundation.css:76` `*::after` · `scroll-behavior !important` |
| `frontend/src/index.css:47` `*::after` · `animation-duration !important` | `frontend/src/styles/feature-ui-foundation.css:76` `*::after` · `animation-duration !important` |
| `frontend/src/index.css:47` `*::after` · `animation-iteration-count !important` | `frontend/src/styles/feature-ui-foundation.css:76` `*::after` · `animation-iteration-count !important` |
| `frontend/src/index.css:47` `*::after` · `transition-duration !important` | `frontend/src/styles/feature-ui-foundation.css:76` `*::after` · `transition-duration !important` |
| `frontend/src/styles/feature-navigation-layout.css:175` `.btn-danger` · `background` | `frontend/src/styles/feature-ui-foundation.css:95` `.btn-danger` · `background` |
| `frontend/src/styles/feature-navigation-layout.css:175` `.btn-danger` · `color` | `frontend/src/styles/feature-ui-foundation.css:95` `.btn-danger` · `color` |
| `frontend/src/styles/feature-ui-foundation.css:22` `button` · `transition` | `frontend/src/styles/feature-component-compat.css:1` `button` · `transition` |
| `frontend/src/styles/base.css:141` `.search-field` · `border-radius` | `frontend/src/styles/feature-component-compat.css:34` `.search-field` · `border-radius` |
| `frontend/src/styles/base.css:152` `.search-field input` · `width` | `frontend/src/styles/feature-component-compat.css:39` `.search-field input` · `width` |
| `frontend/src/styles/base.css:167` `.icon-button` · `border-radius` | `frontend/src/styles/feature-component-compat.css:42` `.icon-button` · `border-radius` |
| `frontend/src/styles/base.css:201` `.content-area` · `max-width` | `frontend/src/styles/feature-component-compat.css:51` `.content-area` · `max-width` |
| `frontend/src/styles/feature-ui-foundation.css:37` `.panel` · `border-radius` | `frontend/src/styles/feature-component-compat.css:54` `.panel` · `border-radius` |
| `frontend/src/styles/feature-ui-foundation.css:37` `.panel` · `box-shadow` | `frontend/src/styles/feature-component-compat.css:54` `.panel` · `box-shadow` |
| `frontend/src/styles/base.css:322` `.panel-header` · `padding` | `frontend/src/styles/feature-component-compat.css:58` `.panel-header` · `padding` |
| `frontend/src/styles/base.css:329` `.panel-header h2` · `font-size` | `frontend/src/styles/feature-component-compat.css:61` `.panel-header h2` · `font-size` |
| `frontend/src/styles/base.css:329` `.panel-header h2` · `letter-spacing` | `frontend/src/styles/feature-component-compat.css:61` `.panel-header h2` · `letter-spacing` |
| `frontend/src/styles/base.css:356` `.page-intro-row h2` · `font-size` | `frontend/src/styles/feature-component-compat.css:68` `.page-intro-row h2` · `font-size` |
| `frontend/src/styles/feature-ui-foundation.css:43` `.btn` · `border-radius` | `frontend/src/styles/feature-component-compat.css:74` `.btn` · `border-radius` |
| `frontend/src/styles/feature-ui-foundation.css:43` `.btn` · `min-height` | `frontend/src/styles/feature-component-compat.css:74` `.btn` · `min-height` |
| `frontend/src/styles/base.css:255` `.btn` · `font-weight` | `frontend/src/styles/feature-component-compat.css:74` `.btn` · `font-weight` |
| `frontend/src/styles/feature-ui-foundation.css:43` `.btn` · `letter-spacing` | `frontend/src/styles/feature-component-compat.css:74` `.btn` · `letter-spacing` |
| `frontend/src/styles/feature-ui-foundation.css:49` `.btn-primary` · `box-shadow` | `frontend/src/styles/feature-component-compat.css:80` `.btn-primary` · `box-shadow` |
| `frontend/src/styles/feature-ui-foundation.css:52` `.btn-primary:hover` · `box-shadow` | `frontend/src/styles/feature-component-compat.css:83` `.btn-primary:hover` · `box-shadow` |
| `frontend/src/styles/feature-study-tools-layout.css:7` `.field-label` · `display` | `frontend/src/styles/feature-component-compat.css:89` `.field-label` · `display` |
| `frontend/src/styles/feature-study-tools-layout.css:7` `.field-label` · `gap` | `frontend/src/styles/feature-component-compat.css:89` `.field-label` · `gap` |
| `frontend/src/styles/feature-study-tools-layout.css:7` `.field-label` · `color` | `frontend/src/styles/feature-component-compat.css:89` `.field-label` · `color` |
| `frontend/src/styles/feature-study-tools-layout.css:7` `.field-label` · `font-size` | `frontend/src/styles/feature-component-compat.css:89` `.field-label` · `font-size` |
| `frontend/src/styles/feature-study-tools-layout.css:7` `.field-label` · `font-weight` | `frontend/src/styles/feature-component-compat.css:89` `.field-label` · `font-weight` |
| `frontend/src/styles/feature-study-tools-layout.css:14` `.field-label input` · `border-radius` | `frontend/src/styles/feature-component-compat.css:96` `.field-label input` · `border-radius` |
| `frontend/src/styles/feature-study-tools-layout.css:14` `.field-label select` · `border-radius` | `frontend/src/styles/feature-component-compat.css:96` `.field-label select` · `border-radius` |
| `frontend/src/styles/feature-study-tools-layout.css:14` `.field-label textarea` · `border-radius` | `frontend/src/styles/feature-component-compat.css:96` `.field-label textarea` · `border-radius` |
| `frontend/src/styles/feature-study-tools-layout.css:14` `.field-label input` · `width` | `frontend/src/styles/feature-component-compat.css:104` `.field-label input` · `width` |
| `frontend/src/styles/feature-study-tools-layout.css:14` `.field-label input` · `padding` | `frontend/src/styles/feature-component-compat.css:104` `.field-label input` · `padding` |
| `frontend/src/styles/feature-study-tools-layout.css:14` `.field-label input` · `border` | `frontend/src/styles/feature-component-compat.css:104` `.field-label input` · `border` |
| `frontend/src/styles/feature-study-tools-layout.css:14` `.field-label input` · `background` | `frontend/src/styles/feature-component-compat.css:104` `.field-label input` · `background` |
| `frontend/src/styles/feature-study-tools-layout.css:14` `.field-label input` · `color` | `frontend/src/styles/feature-component-compat.css:104` `.field-label input` · `color` |
| `frontend/src/styles/feature-study-tools-layout.css:14` `.field-label select` · `width` | `frontend/src/styles/feature-component-compat.css:104` `.field-label select` · `width` |
| `frontend/src/styles/feature-study-tools-layout.css:14` `.field-label select` · `padding` | `frontend/src/styles/feature-component-compat.css:104` `.field-label select` · `padding` |
| `frontend/src/styles/feature-study-tools-layout.css:14` `.field-label select` · `border` | `frontend/src/styles/feature-component-compat.css:104` `.field-label select` · `border` |
| `frontend/src/styles/feature-study-tools-layout.css:14` `.field-label select` · `background` | `frontend/src/styles/feature-component-compat.css:104` `.field-label select` · `background` |
| `frontend/src/styles/feature-study-tools-layout.css:14` `.field-label select` · `color` | `frontend/src/styles/feature-component-compat.css:104` `.field-label select` · `color` |
| `frontend/src/styles/feature-study-tools-layout.css:14` `.field-label textarea` · `width` | `frontend/src/styles/feature-component-compat.css:104` `.field-label textarea` · `width` |
| `frontend/src/styles/feature-study-tools-layout.css:14` `.field-label textarea` · `padding` | `frontend/src/styles/feature-component-compat.css:104` `.field-label textarea` · `padding` |
| `frontend/src/styles/feature-study-tools-layout.css:14` `.field-label textarea` · `border` | `frontend/src/styles/feature-component-compat.css:104` `.field-label textarea` · `border` |
| `frontend/src/styles/feature-study-tools-layout.css:14` `.field-label textarea` · `background` | `frontend/src/styles/feature-component-compat.css:104` `.field-label textarea` · `background` |
| `frontend/src/styles/feature-study-tools-layout.css:14` `.field-label textarea` · `color` | `frontend/src/styles/feature-component-compat.css:104` `.field-label textarea` · `color` |
| `frontend/src/styles/feature-component-compat.css:104` `.field-label textarea` · `min-height` | `frontend/src/styles/feature-component-compat.css:114` `.field-label textarea` · `min-height` |
| `frontend/src/styles/feature-study-tools-layout.css:27` `.field-label textarea` · `resize` | `frontend/src/styles/feature-component-compat.css:114` `.field-label textarea` · `resize` |
| `frontend/src/styles/base.css:231` `.alert` · `border-radius` | `frontend/src/styles/feature-component-compat.css:125` `.alert` · `border-radius` |
| `frontend/src/styles/feature-navigation-layout.css:18` `.alert-info` · `background` | `frontend/src/styles/feature-component-compat.css:130` `.alert-info` · `background` |
| `frontend/src/styles/feature-navigation-layout.css:18` `.alert-info` · `color` | `frontend/src/styles/feature-component-compat.css:130` `.alert-info` · `color` |
| `frontend/src/styles/feature-ai-layout.css:2` `.ai-layout` · `align-items` | `frontend/src/styles/feature-component-compat.css:135` `.ai-layout` · `align-items` |
| `frontend/src/styles/feature-ai-layout.css:2` `.ai-layout` · `gap` | `frontend/src/styles/feature-component-compat.css:135` `.ai-layout` · `gap` |
| `frontend/src/styles/feature-bookmarks-layout.css:1` `.question-card` · `padding` | `frontend/src/styles/feature-component-compat.css:166` `.question-card` · `padding` |
| `frontend/src/styles/feature-study-tools-layout.css:45` `.plan-row` · `padding` | `frontend/src/styles/feature-component-compat.css:174` `.plan-row` · `padding` |
| `frontend/src/styles/feature-imports-layout.css:111` `.status-pill` · `border-radius` | `frontend/src/styles/feature-component-compat.css:182` `.status-pill` · `border-radius` |
| `frontend/src/styles/base.css:369` `.count-pill` · `border-radius` | `frontend/src/styles/feature-component-compat.css:182` `.count-pill` · `border-radius` |
| `frontend/src/styles/feature-ai-layout.css:7` `.ai-hero` · `border-radius` | `frontend/src/styles/feature-component-compat.css:186` `.ai-hero` · `border-radius` |
| `frontend/src/styles/feature-ai-layout.css:7` `.ai-hero` · `background` | `frontend/src/styles/feature-component-compat.css:186` `.ai-hero` · `background` |
| `frontend/src/styles/feature-settings-layout.css:2` `.settings-card` · `padding` | `frontend/src/styles/feature-component-compat.css:207` `.settings-card` · `padding` |
| `frontend/src/styles/feature-settings-layout.css:5` `.settings-card h2` · `font-size` | `frontend/src/styles/feature-component-compat.css:210` `.settings-card h2` · `font-size` |
| `frontend/src/styles/feature-settings-layout.css:12` `.settings-row` · `padding` | `frontend/src/styles/feature-component-compat.css:214` `.settings-row` · `padding` |
| `frontend/src/styles/feature-onboarding-layout.css:91` `.candidate-form` · `padding` | `frontend/src/styles/feature-component-compat.css:218` `.candidate-form` · `padding` |
| `frontend/src/styles/feature-navigation-layout.css:86` `.syllabus-admin-workspace` · `display` | `frontend/src/styles/feature-component-compat.css:225` `.syllabus-admin-workspace` · `display` |
| `frontend/src/styles/feature-navigation-layout.css:86` `.syllabus-admin-workspace` · `gap` | `frontend/src/styles/feature-component-compat.css:225` `.syllabus-admin-workspace` · `gap` |
| `frontend/src/styles/feature-ui-foundation.css:99` `.ui-button-sm` · `min-height` | `frontend/src/styles/feature-component-compat.css:257` `.ui-button-sm` · `min-height` |
| `frontend/src/styles/feature-ui-foundation.css:99` `.ui-button-sm` · `padding-inline` | `frontend/src/styles/feature-component-compat.css:257` `.ui-button-sm` · `padding-inline` |
| `frontend/src/styles/feature-ui-foundation.css:99` `.ui-button-sm` · `font-size` | `frontend/src/styles/feature-component-compat.css:257` `.ui-button-sm` · `font-size` |
| `frontend/src/styles/feature-ui-foundation.css:104` `.ui-button-lg` · `min-height` | `frontend/src/styles/feature-component-compat.css:262` `.ui-button-lg` · `min-height` |
| `frontend/src/styles/feature-ui-foundation.css:104` `.ui-button-lg` · `padding-inline` | `frontend/src/styles/feature-component-compat.css:262` `.ui-button-lg` · `padding-inline` |
| `frontend/src/styles/feature-ui-foundation.css:104` `.ui-button-lg` · `font-size` | `frontend/src/styles/feature-component-compat.css:262` `.ui-button-lg` · `font-size` |
| `frontend/src/styles/feature-ui-foundation.css:109` `.ui-button-icon` · `width` | `frontend/src/styles/feature-component-compat.css:267` `.ui-button-icon` · `width` |
| `frontend/src/styles/feature-ui-foundation.css:109` `.ui-button-icon` · `min-width` | `frontend/src/styles/feature-component-compat.css:267` `.ui-button-icon` · `min-width` |
| `frontend/src/styles/feature-ui-foundation.css:109` `.ui-button-icon` · `padding` | `frontend/src/styles/feature-component-compat.css:267` `.ui-button-icon` · `padding` |
| `frontend/src/styles/feature-ui-foundation.css:86` `.btn-ghost` · `background` | `frontend/src/styles/feature-component-compat.css:272` `.btn-ghost` · `background` |
| `frontend/src/styles/feature-ui-foundation.css:86` `.btn-ghost` · `color` | `frontend/src/styles/feature-component-compat.css:272` `.btn-ghost` · `color` |
| `frontend/src/styles/feature-ui-foundation.css:90` `.btn-outline` · `background` | `frontend/src/styles/feature-component-compat.css:276` `.btn-outline` · `background` |
| `frontend/src/styles/feature-ui-foundation.css:90` `.btn-outline` · `color` | `frontend/src/styles/feature-component-compat.css:276` `.btn-outline` · `color` |
| `frontend/src/styles/feature-ui-foundation.css:90` `.btn-outline` · `border` | `frontend/src/styles/feature-component-compat.css:276` `.btn-outline` · `border` |
| `frontend/src/styles/feature-ui-foundation.css:95` `.btn-danger` · `background` | `frontend/src/styles/feature-component-compat.css:281` `.btn-danger` · `background` |
| `frontend/src/styles/feature-ui-foundation.css:95` `.btn-danger` · `color` | `frontend/src/styles/feature-component-compat.css:281` `.btn-danger` · `color` |
| `frontend/src/styles/feature-ui-foundation.css:119` `.ui-card-header` · `display` | `frontend/src/styles/feature-component-compat.css:288` `.ui-card-header` · `display` |
| `frontend/src/styles/feature-ui-foundation.css:119` `.ui-card-header` · `gap` | `frontend/src/styles/feature-component-compat.css:288` `.ui-card-header` · `gap` |
| `frontend/src/styles/feature-ui-foundation.css:119` `.ui-card-header` · `padding` | `frontend/src/styles/feature-component-compat.css:288` `.ui-card-header` · `padding` |
| `frontend/src/styles/feature-ui-foundation.css:124` `.ui-card-title` · `font-size` | `frontend/src/styles/feature-component-compat.css:293` `.ui-card-title` · `font-size` |
| `frontend/src/styles/feature-ui-foundation.css:124` `.ui-card-title` · `font-weight` | `frontend/src/styles/feature-component-compat.css:293` `.ui-card-title` · `font-weight` |
| `frontend/src/styles/feature-ui-foundation.css:124` `.ui-card-title` · `letter-spacing` | `frontend/src/styles/feature-component-compat.css:293` `.ui-card-title` · `letter-spacing` |
| `frontend/src/styles/feature-ui-foundation.css:124` `.ui-card-title` · `margin` | `frontend/src/styles/feature-component-compat.css:293` `.ui-card-title` · `margin` |
| `frontend/src/styles/feature-ui-foundation.css:131` `.ui-card-description` · `font-size` | `frontend/src/styles/feature-component-compat.css:299` `.ui-card-description` · `font-size` |
| `frontend/src/styles/feature-ui-foundation.css:131` `.ui-card-description` · `color` | `frontend/src/styles/feature-component-compat.css:299` `.ui-card-description` · `color` |
| `frontend/src/styles/feature-ui-foundation.css:131` `.ui-card-description` · `margin` | `frontend/src/styles/feature-component-compat.css:299` `.ui-card-description` · `margin` |
| `frontend/src/styles/feature-ui-foundation.css:131` `.ui-card-description` · `line-height` | `frontend/src/styles/feature-component-compat.css:299` `.ui-card-description` · `line-height` |
| `frontend/src/styles/feature-ui-foundation.css:137` `.ui-card-content` · `padding` | `frontend/src/styles/feature-component-compat.css:305` `.ui-card-content` · `padding` |
| `frontend/src/styles/feature-auth-layout.css:110` `.sidebar` · `width` | `frontend/src/styles/feature-component-compat.css:361` `.sidebar` · `width` |
| `frontend/src/styles/feature-auth-layout.css:250` `.main-area` · `margin-left` | `frontend/src/styles/feature-component-compat.css:364` `.main-area` · `margin-left` |
| `frontend/src/styles/feature-ui-foundation.css:76` `*` · `scroll-behavior !important` | `frontend/src/styles/feature-component-compat.css:392` `*` · `scroll-behavior !important` |
| `frontend/src/styles/feature-ui-foundation.css:76` `*` · `animation-duration !important` | `frontend/src/styles/feature-component-compat.css:392` `*` · `animation-duration !important` |
| `frontend/src/styles/feature-ui-foundation.css:76` `*` · `animation-iteration-count !important` | `frontend/src/styles/feature-component-compat.css:392` `*` · `animation-iteration-count !important` |
| `frontend/src/styles/feature-ui-foundation.css:76` `*` · `transition-duration !important` | `frontend/src/styles/feature-component-compat.css:392` `*` · `transition-duration !important` |
| `frontend/src/styles/feature-ui-foundation.css:76` `*::before` · `scroll-behavior !important` | `frontend/src/styles/feature-component-compat.css:392` `*::before` · `scroll-behavior !important` |
| `frontend/src/styles/feature-ui-foundation.css:76` `*::before` · `animation-duration !important` | `frontend/src/styles/feature-component-compat.css:392` `*::before` · `animation-duration !important` |
| `frontend/src/styles/feature-ui-foundation.css:76` `*::before` · `animation-iteration-count !important` | `frontend/src/styles/feature-component-compat.css:392` `*::before` · `animation-iteration-count !important` |
| `frontend/src/styles/feature-ui-foundation.css:76` `*::before` · `transition-duration !important` | `frontend/src/styles/feature-component-compat.css:392` `*::before` · `transition-duration !important` |
| `frontend/src/styles/feature-ui-foundation.css:76` `*::after` · `scroll-behavior !important` | `frontend/src/styles/feature-component-compat.css:392` `*::after` · `scroll-behavior !important` |
| `frontend/src/styles/feature-ui-foundation.css:76` `*::after` · `animation-duration !important` | `frontend/src/styles/feature-component-compat.css:392` `*::after` · `animation-duration !important` |
| `frontend/src/styles/feature-ui-foundation.css:76` `*::after` · `animation-iteration-count !important` | `frontend/src/styles/feature-component-compat.css:392` `*::after` · `animation-iteration-count !important` |
| `frontend/src/styles/feature-ui-foundation.css:76` `*::after` · `transition-duration !important` | `frontend/src/styles/feature-component-compat.css:392` `*::after` · `transition-duration !important` |
| `frontend/src/styles/base.css:33` `.app-shell` · `min-height` | `frontend/src/styles/shell.css:5` `.app-shell` · `min-height` |
| `frontend/src/styles/feature-component-compat.css:11` `.app-shell` · `background` | `frontend/src/styles/shell.css:5` `.app-shell` · `background` |
| `frontend/src/styles/feature-component-compat.css:14` `.sidebar` · `border-right` | `frontend/src/styles/shell.css:10` `.sidebar` · `border-right` |
| `frontend/src/styles/feature-component-compat.css:14` `.sidebar` · `box-shadow` | `frontend/src/styles/shell.css:10` `.sidebar` · `box-shadow` |
| `frontend/src/styles/feature-component-compat.css:21` `.logo-mark` · `box-shadow` | `frontend/src/styles/shell.css:38` `.logo-mark` · `box-shadow` |
| `frontend/src/styles/feature-component-compat.css:24` `.nav-item` · `min-height` | `frontend/src/styles/shell.css:96` `.nav-item` · `min-height` |
| `frontend/src/styles/feature-component-compat.css:24` `.nav-item` · `border-radius` | `frontend/src/styles/shell.css:96` `.nav-item` · `border-radius` |
| `frontend/src/styles/base.css:39` `.main-area` · `min-width` | `frontend/src/styles/shell.css:242` `.main-area` · `min-width` |
| `frontend/src/styles/feature-component-compat.css:361` `.sidebar` · `width` | `frontend/src/styles/shell.css:246` `.sidebar` · `width` |
| `frontend/src/styles/feature-auth-layout.css:110` `.sidebar` · `padding` | `frontend/src/styles/shell.css:246` `.sidebar` · `padding` |
| `frontend/src/styles/feature-component-compat.css:364` `.main-area` · `margin-left` | `frontend/src/styles/shell.css:250` `.main-area` · `margin-left` |
| `frontend/src/styles/base.css:43` `.topbar` · `min-height` | `frontend/src/styles/shell.css:305` `.topbar` · `min-height` |
| `frontend/src/styles/base.css:43` `.topbar` · `gap` | `frontend/src/styles/shell.css:305` `.topbar` · `gap` |
| `frontend/src/styles/base.css:43` `.topbar` · `padding` | `frontend/src/styles/shell.css:305` `.topbar` · `padding` |
| `frontend/src/styles/base.css:43` `.topbar` · `background` | `frontend/src/styles/shell.css:305` `.topbar` · `background` |
| `frontend/src/styles/feature-component-compat.css:31` `.topbar` · `border-bottom-color` | `frontend/src/styles/shell.css:305` `.topbar` · `border-bottom-color` |
| `frontend/src/styles/base.css:60` `.page-heading h1` · `font-size` | `frontend/src/styles/shell.css:312` `.page-heading h1` · `font-size` |
| `frontend/src/styles/base.css:60` `.page-heading h1` · `letter-spacing` | `frontend/src/styles/shell.css:312` `.page-heading h1` · `letter-spacing` |
| `frontend/src/styles/base.css:66` `.page-heading p` · `color` | `frontend/src/styles/shell.css:317` `.page-heading p` · `color` |
| `frontend/src/styles/base.css:66` `.page-heading p` · `font-size` | `frontend/src/styles/shell.css:317` `.page-heading p` · `font-size` |
| `frontend/src/styles/base.css:71` `.top-actions` · `gap` | `frontend/src/styles/shell.css:321` `.top-actions` · `gap` |
| `frontend/src/styles/base.css:141` `.search-field` · `height` | `frontend/src/styles/shell.css:324` `.search-field` · `height` |
| `frontend/src/styles/feature-component-compat.css:34` `.search-field` · `border-radius` | `frontend/src/styles/shell.css:324` `.search-field` · `border-radius` |
| `frontend/src/styles/base.css:141` `.search-field` · `background` | `frontend/src/styles/shell.css:324` `.search-field` · `background` |
| `frontend/src/styles/base.css:141` `.search-field` · `color` | `frontend/src/styles/shell.css:324` `.search-field` · `color` |
| `frontend/src/styles/feature-component-compat.css:39` `.search-field input` · `width` | `frontend/src/styles/shell.css:332` `.search-field input` · `width` |
| `frontend/src/styles/base.css:152` `.search-field input` · `color` | `frontend/src/styles/shell.css:332` `.search-field input` · `color` |
| `frontend/src/styles/base.css:152` `.search-field input` · `font-size` | `frontend/src/styles/shell.css:332` `.search-field input` · `font-size` |
| `frontend/src/styles/base.css:161` `.search-field kbd` · `border` | `frontend/src/styles/shell.css:337` `.search-field kbd` · `border` |
| `frontend/src/styles/base.css:161` `.search-field kbd` · `border-radius` | `frontend/src/styles/shell.css:337` `.search-field kbd` · `border-radius` |
| `frontend/src/styles/base.css:161` `.search-field kbd` · `font-size` | `frontend/src/styles/shell.css:337` `.search-field kbd` · `font-size` |
| `frontend/src/styles/base.css:79` `.global-search-results` · `border-radius` | `frontend/src/styles/shell.css:347` `.global-search-results` · `border-radius` |
| `frontend/src/styles/base.css:79` `.global-search-results` · `background` | `frontend/src/styles/shell.css:347` `.global-search-results` · `background` |
| `frontend/src/styles/base.css:79` `.global-search-results` · `box-shadow` | `frontend/src/styles/shell.css:347` `.global-search-results` · `box-shadow` |
| `frontend/src/styles/base.css:114` `.global-search-group button` · `border-radius` | `frontend/src/styles/shell.css:353` `.global-search-group button` · `border-radius` |
| `frontend/src/styles/base.css:114` `.global-search-group button` · `padding` | `frontend/src/styles/shell.css:353` `.global-search-group button` · `padding` |
| `frontend/src/styles/base.css:167` `.icon-button` · `width` | `frontend/src/styles/shell.css:357` `.icon-button` · `width` |
| `frontend/src/styles/base.css:167` `.icon-button` · `height` | `frontend/src/styles/shell.css:357` `.icon-button` · `height` |
| `frontend/src/styles/feature-component-compat.css:42` `.icon-button` · `border-radius` | `frontend/src/styles/shell.css:357` `.icon-button` · `border-radius` |
| `frontend/src/styles/base.css:167` `.icon-button` · `background` | `frontend/src/styles/shell.css:357` `.icon-button` · `background` |
| `frontend/src/styles/base.css:167` `.icon-button` · `color` | `frontend/src/styles/shell.css:357` `.icon-button` · `color` |
| `frontend/src/styles/base.css:167` `.icon-button` · `font-size` | `frontend/src/styles/shell.css:357` `.icon-button` · `font-size` |
| `frontend/src/styles/feature-component-compat.css:45` `.icon-button:hover` · `background` | `frontend/src/styles/shell.css:367` `.icon-button:hover` · `background` |
| `frontend/src/styles/feature-component-compat.css:45` `.icon-button:hover` · `color` | `frontend/src/styles/shell.css:367` `.icon-button:hover` · `color` |
| `frontend/src/styles/feature-component-compat.css:45` `.icon-button:hover` · `border-color` | `frontend/src/styles/shell.css:367` `.icon-button:hover` · `border-color` |
| `frontend/src/styles/base.css:179` `.notification-toggle i` · `background` | `frontend/src/styles/shell.css:372` `.notification-toggle i` · `background` |
| `frontend/src/styles/base.css:189` `.mobile-brand` · `display` | `frontend/src/styles/shell.css:375` `.mobile-brand` · `display` |
| `frontend/src/styles/base.css:189` `.mobile-brand` · `align-items` | `frontend/src/styles/shell.css:375` `.mobile-brand` · `align-items` |
| `frontend/src/styles/base.css:189` `.mobile-brand` · `gap` | `frontend/src/styles/shell.css:375` `.mobile-brand` · `gap` |
| `frontend/src/styles/base.css:196` `.mobile-brand .logo-mark` · `width` | `frontend/src/styles/shell.css:382` `.mobile-brand .logo-mark` · `width` |
| `frontend/src/styles/base.css:196` `.mobile-brand .logo-mark` · `height` | `frontend/src/styles/shell.css:382` `.mobile-brand .logo-mark` · `height` |
| `frontend/src/styles/feature-component-compat.css:51` `.content-area` · `max-width` | `frontend/src/styles/shell.css:398` `.content-area` · `max-width` |
| `frontend/src/styles/base.css:201` `.content-area` · `padding` | `frontend/src/styles/shell.css:398` `.content-area` · `padding` |
| `frontend/src/styles/base.css:206` `.footer-note` · `color` | `frontend/src/styles/shell.css:402` `.footer-note` · `color` |
| `frontend/src/styles/base.css:214` `.loading-line` · `background` | `frontend/src/styles/shell.css:407` `.loading-line` · `background` |
| `frontend/src/styles/base.css:219` `.loading-line span` · `background` | `frontend/src/styles/shell.css:410` `.loading-line span` · `background` |
| `frontend/src/styles/feature-component-compat.css:125` `.alert` · `border` | `frontend/src/styles/shell.css:413` `.alert` · `border` |
| `frontend/src/styles/feature-component-compat.css:125` `.alert` · `border-radius` | `frontend/src/styles/shell.css:413` `.alert` · `border-radius` |
| `frontend/src/styles/base.css:247` `.alert-error` · `background` | `frontend/src/styles/shell.css:417` `.alert-error` · `background` |
| `frontend/src/styles/base.css:247` `.alert-error` · `color` | `frontend/src/styles/shell.css:417` `.alert-error` · `color` |
| `frontend/src/styles/base.css:251` `.alert-success` · `background` | `frontend/src/styles/shell.css:422` `.alert-success` · `background` |
| `frontend/src/styles/base.css:251` `.alert-success` · `color` | `frontend/src/styles/shell.css:422` `.alert-success` · `color` |
| `frontend/src/styles/feature-component-compat.css:130` `.alert-info` · `background` | `frontend/src/styles/shell.css:427` `.alert-info` · `background` |
| `frontend/src/styles/feature-component-compat.css:130` `.alert-info` · `color` | `frontend/src/styles/shell.css:427` `.alert-info` · `color` |
| `frontend/src/styles/feature-auth-layout.css:41` `.mobile-nav` · `display` | `frontend/src/styles/shell.css:434` `.mobile-nav` · `display` |
| `frontend/src/styles/feature-navigation-layout.css:47` `.mobile-nav` · `justify-content` | `frontend/src/styles/shell.css:469` `.mobile-nav` · `justify-content` |
| `frontend/src/styles/feature-navigation-layout.css:53` `.mobile-nav-item` · `min-width` | `frontend/src/styles/shell.css:480` `.mobile-nav-item` · `min-width` |
| `frontend/src/styles/feature-navigation-layout.css:57` `.content-area` · `padding-bottom` | `frontend/src/styles/shell.css:503` `.content-area` · `padding-bottom` |
| `frontend/src/styles/feature-component-compat.css:257` `.ui-button-sm` · `min-height` | `frontend/src/styles/primitives.css:81` `.ui-button-sm` · `min-height` |
| `frontend/src/styles/feature-component-compat.css:257` `.ui-button-sm` · `padding-inline` | `frontend/src/styles/primitives.css:81` `.ui-button-sm` · `padding-inline` |
| `frontend/src/styles/feature-component-compat.css:257` `.ui-button-sm` · `font-size` | `frontend/src/styles/primitives.css:81` `.ui-button-sm` · `font-size` |
| `frontend/src/styles/feature-component-compat.css:262` `.ui-button-lg` · `min-height` | `frontend/src/styles/primitives.css:87` `.ui-button-lg` · `min-height` |
| `frontend/src/styles/feature-component-compat.css:262` `.ui-button-lg` · `padding-inline` | `frontend/src/styles/primitives.css:87` `.ui-button-lg` · `padding-inline` |
| `frontend/src/styles/feature-component-compat.css:262` `.ui-button-lg` · `font-size` | `frontend/src/styles/primitives.css:87` `.ui-button-lg` · `font-size` |
| `frontend/src/styles/feature-component-compat.css:267` `.ui-button-icon` · `width` | `frontend/src/styles/primitives.css:93` `.ui-button-icon` · `width` |
| `frontend/src/styles/feature-component-compat.css:267` `.ui-button-icon` · `padding` | `frontend/src/styles/primitives.css:93` `.ui-button-icon` · `padding` |
| `frontend/src/styles/feature-component-compat.css:288` `.ui-card-header` · `display` | `frontend/src/styles/primitives.css:110` `.ui-card-header` · `display` |
| `frontend/src/styles/feature-component-compat.css:288` `.ui-card-header` · `gap` | `frontend/src/styles/primitives.css:110` `.ui-card-header` · `gap` |
| `frontend/src/styles/feature-component-compat.css:288` `.ui-card-header` · `padding` | `frontend/src/styles/primitives.css:110` `.ui-card-header` · `padding` |
| `frontend/src/styles/feature-component-compat.css:293` `.ui-card-title` · `margin` | `frontend/src/styles/primitives.css:115` `.ui-card-title` · `margin` |
| `frontend/src/styles/feature-component-compat.css:293` `.ui-card-title` · `font-size` | `frontend/src/styles/primitives.css:115` `.ui-card-title` · `font-size` |
| `frontend/src/styles/feature-component-compat.css:293` `.ui-card-title` · `font-weight` | `frontend/src/styles/primitives.css:115` `.ui-card-title` · `font-weight` |
| `frontend/src/styles/feature-component-compat.css:293` `.ui-card-title` · `letter-spacing` | `frontend/src/styles/primitives.css:115` `.ui-card-title` · `letter-spacing` |
| `frontend/src/styles/feature-component-compat.css:299` `.ui-card-description` · `margin` | `frontend/src/styles/primitives.css:121` `.ui-card-description` · `margin` |
| `frontend/src/styles/feature-component-compat.css:299` `.ui-card-description` · `color` | `frontend/src/styles/primitives.css:121` `.ui-card-description` · `color` |
| `frontend/src/styles/feature-component-compat.css:299` `.ui-card-description` · `font-size` | `frontend/src/styles/primitives.css:121` `.ui-card-description` · `font-size` |
| `frontend/src/styles/feature-component-compat.css:299` `.ui-card-description` · `line-height` | `frontend/src/styles/primitives.css:121` `.ui-card-description` · `line-height` |
| `frontend/src/styles/feature-component-compat.css:305` `.ui-card-content` · `padding` | `frontend/src/styles/primitives.css:127` `.ui-card-content` · `padding` |
| `frontend/src/styles/feature-component-compat.css:308` `.ui-badge` · `display` | `frontend/src/styles/primitives.css:136` `.ui-badge` · `display` |
| `frontend/src/styles/feature-component-compat.css:308` `.ui-badge` · `align-items` | `frontend/src/styles/primitives.css:136` `.ui-badge` · `align-items` |
| `frontend/src/styles/feature-component-compat.css:308` `.ui-badge` · `width` | `frontend/src/styles/primitives.css:136` `.ui-badge` · `width` |
| `frontend/src/styles/feature-component-compat.css:308` `.ui-badge` · `border-radius` | `frontend/src/styles/primitives.css:136` `.ui-badge` · `border-radius` |
| `frontend/src/styles/feature-component-compat.css:308` `.ui-badge` · `padding` | `frontend/src/styles/primitives.css:136` `.ui-badge` · `padding` |
| `frontend/src/styles/feature-component-compat.css:308` `.ui-badge` · `font-size` | `frontend/src/styles/primitives.css:136` `.ui-badge` · `font-size` |
| `frontend/src/styles/feature-component-compat.css:308` `.ui-badge` · `font-weight` | `frontend/src/styles/primitives.css:136` `.ui-badge` · `font-weight` |
| `frontend/src/styles/feature-component-compat.css:308` `.ui-badge` · `line-height` | `frontend/src/styles/primitives.css:136` `.ui-badge` · `line-height` |
| `frontend/src/styles/feature-component-compat.css:318` `.ui-badge-default` · `background` | `frontend/src/styles/primitives.css:149` `.ui-badge-default` · `background` |
| `frontend/src/styles/feature-component-compat.css:318` `.ui-badge-default` · `color` | `frontend/src/styles/primitives.css:149` `.ui-badge-default` · `color` |
| `frontend/src/styles/feature-component-compat.css:322` `.ui-badge-secondary` · `background` | `frontend/src/styles/primitives.css:153` `.ui-badge-secondary` · `background` |
| `frontend/src/styles/feature-component-compat.css:322` `.ui-badge-secondary` · `color` | `frontend/src/styles/primitives.css:153` `.ui-badge-secondary` · `color` |
| `frontend/src/styles/feature-component-compat.css:326` `.ui-badge-success` · `background` | `frontend/src/styles/primitives.css:158` `.ui-badge-success` · `background` |
| `frontend/src/styles/feature-component-compat.css:326` `.ui-badge-success` · `color` | `frontend/src/styles/primitives.css:158` `.ui-badge-success` · `color` |
| `frontend/src/styles/feature-component-compat.css:330` `.ui-badge-warning` · `background` | `frontend/src/styles/primitives.css:162` `.ui-badge-warning` · `background` |
| `frontend/src/styles/feature-component-compat.css:330` `.ui-badge-warning` · `color` | `frontend/src/styles/primitives.css:162` `.ui-badge-warning` · `color` |
| `frontend/src/styles/feature-component-compat.css:334` `.ui-badge-destructive` · `background` | `frontend/src/styles/primitives.css:166` `.ui-badge-destructive` · `background` |
| `frontend/src/styles/feature-component-compat.css:334` `.ui-badge-destructive` · `color` | `frontend/src/styles/primitives.css:166` `.ui-badge-destructive` · `color` |
| `frontend/src/styles/feature-component-compat.css:338` `.ui-badge-outline` · `color` | `frontend/src/styles/primitives.css:170` `.ui-badge-outline` · `color` |
| `frontend/src/styles/feature-component-compat.css:237` `.ui-input` · `display` | `frontend/src/styles/primitives.css:175` `.ui-input` · `display` |
| `frontend/src/styles/feature-component-compat.css:237` `.ui-input` · `width` | `frontend/src/styles/primitives.css:175` `.ui-input` · `width` |
| `frontend/src/styles/feature-component-compat.css:237` `.ui-input` · `border` | `frontend/src/styles/primitives.css:175` `.ui-input` · `border` |
| `frontend/src/styles/feature-component-compat.css:237` `.ui-input` · `background` | `frontend/src/styles/primitives.css:175` `.ui-input` · `background` |
| `frontend/src/styles/feature-component-compat.css:237` `.ui-input` · `color` | `frontend/src/styles/primitives.css:175` `.ui-input` · `color` |
| `frontend/src/styles/feature-component-compat.css:237` `.ui-input` · `box-shadow` | `frontend/src/styles/primitives.css:175` `.ui-input` · `box-shadow` |
| `frontend/src/styles/feature-component-compat.css:237` `.ui-input` · `font-size` | `frontend/src/styles/primitives.css:175` `.ui-input` · `font-size` |
| `frontend/src/styles/feature-component-compat.css:237` `.ui-input` · `padding` | `frontend/src/styles/primitives.css:190` `.ui-input` · `padding` |
| `frontend/src/styles/feature-component-compat.css:248` `.ui-input::placeholder` · `color` | `frontend/src/styles/primitives.css:200` `.ui-input::placeholder` · `color` |
| `frontend/src/styles/feature-component-compat.css:252` `.ui-input:focus-visible` · `border-color` | `frontend/src/styles/primitives.css:204` `.ui-input:focus-visible` · `border-color` |
| `frontend/src/styles/feature-component-compat.css:252` `.ui-input:focus-visible` · `box-shadow` | `frontend/src/styles/primitives.css:204` `.ui-input:focus-visible` · `box-shadow` |
| `frontend/src/styles/feature-component-compat.css:342` `.ui-separator` · `background` | `frontend/src/styles/primitives.css:216` `.ui-separator` · `background` |
| `frontend/src/styles/feature-component-compat.css:346` `.ui-separator-horizontal` · `height` | `frontend/src/styles/primitives.css:220` `.ui-separator-horizontal` · `height` |
| `frontend/src/styles/feature-component-compat.css:346` `.ui-separator-horizontal` · `width` | `frontend/src/styles/primitives.css:220` `.ui-separator-horizontal` · `width` |
| `frontend/src/styles/feature-component-compat.css:350` `.ui-separator-vertical` · `width` | `frontend/src/styles/primitives.css:224` `.ui-separator-vertical` · `width` |
| `frontend/src/styles/feature-component-compat.css:350` `.ui-separator-vertical` · `align-self` | `frontend/src/styles/primitives.css:224` `.ui-separator-vertical` · `align-self` |
| `frontend/src/styles/feature-component-compat.css:54` `.panel` · `border-radius` | `frontend/src/styles/theme-foundation.css:2` `.panel` · `border-radius` |
| `frontend/src/styles/base.css:315` `.panel` · `background` | `frontend/src/styles/theme-foundation.css:2` `.panel` · `background` |
| `frontend/src/styles/feature-component-compat.css:54` `.panel` · `box-shadow` | `frontend/src/styles/theme-foundation.css:2` `.panel` · `box-shadow` |
| `frontend/src/styles/feature-component-compat.css:157` `.question-card` · `border-radius` | `frontend/src/styles/theme-foundation.css:2` `.question-card` · `border-radius` |
| `frontend/src/styles/feature-component-compat.css:74` `.btn` · `border-radius` | `frontend/src/styles/theme-foundation.css:15` `.btn` · `border-radius` |
| `frontend/src/styles/feature-component-compat.css:74` `.btn` · `min-height` | `frontend/src/styles/theme-foundation.css:15` `.btn` · `min-height` |
| `frontend/src/styles/base.css:274` `.btn-primary` · `background` | `frontend/src/styles/theme-foundation.css:19` `.btn-primary` · `background` |
| `frontend/src/styles/base.css:274` `.btn-primary` · `color` | `frontend/src/styles/theme-foundation.css:19` `.btn-primary` · `color` |
| `frontend/src/styles/feature-component-compat.css:80` `.btn-primary` · `box-shadow` | `frontend/src/styles/theme-foundation.css:19` `.btn-primary` · `box-shadow` |
| `frontend/src/styles/base.css:289` `.text-button` · `color` | `frontend/src/styles/theme-foundation.css:28` `.text-button` · `color` |
| `frontend/src/styles/feature-auth-layout.css:35` `.auth-switch button` · `color` | `frontend/src/styles/theme-foundation.css:28` `.auth-switch button` · `color` |
| `frontend/src/styles/base.css:301` `.eyebrow` · `color` | `frontend/src/styles/theme-foundation.css:32` `.eyebrow` · `color` |
| `frontend/src/styles/shell.css:38` `.logo-mark` · `background` | `frontend/src/styles/theme-foundation.css:35` `.logo-mark` · `background` |
| `frontend/src/styles/shell.css:38` `.logo-mark` · `color` | `frontend/src/styles/theme-foundation.css:35` `.logo-mark` · `color` |
| `frontend/src/styles/feature-component-compat.css:96` `.field-label input` · `border-radius` | `frontend/src/styles/theme-foundation.css:39` `.field-label input` · `border-radius` |
| `frontend/src/styles/feature-component-compat.css:96` `.field-label select` · `border-radius` | `frontend/src/styles/theme-foundation.css:39` `.field-label select` · `border-radius` |
| `frontend/src/styles/feature-component-compat.css:96` `.field-label textarea` · `border-radius` | `frontend/src/styles/theme-foundation.css:39` `.field-label textarea` · `border-radius` |
| `frontend/src/styles/feature-component-compat.css:166` `.question-card` · `padding` | `frontend/src/styles/theme-foundation.css:44` `.question-card` · `padding` |
| `frontend/src/styles/shell.css:267` `.sidebar-is-collapsed .sidebar-collapse-button` · `display` | `frontend/src/styles/theme-foundation.css:300` `.sidebar-is-collapsed .sidebar-collapse-button` · `display` |
| `frontend/src/styles/feature-settings-layout.css:33` `.theme-choice` · `display` | `frontend/src/styles/theme-foundation.css:493` `.theme-choice` · `display` |
| `frontend/src/styles/feature-settings-layout.css:33` `.theme-choice` · `gap` | `frontend/src/styles/theme-foundation.css:493` `.theme-choice` · `gap` |
| `frontend/src/styles/feature-settings-layout.css:38` `.theme-option` · `padding` | `frontend/src/styles/theme-foundation.css:498` `.theme-option` · `padding` |
| `frontend/src/styles/feature-settings-layout.css:38` `.theme-option` · `border` | `frontend/src/styles/theme-foundation.css:498` `.theme-option` · `border` |
| `frontend/src/styles/feature-settings-layout.css:38` `.theme-option` · `border-radius` | `frontend/src/styles/theme-foundation.css:498` `.theme-option` · `border-radius` |
| `frontend/src/styles/feature-settings-layout.css:38` `.theme-option` · `background` | `frontend/src/styles/theme-foundation.css:498` `.theme-option` · `background` |
| `frontend/src/styles/feature-settings-layout.css:38` `.theme-option` · `color` | `frontend/src/styles/theme-foundation.css:498` `.theme-option` · `color` |
| `frontend/src/styles/feature-settings-layout.css:38` `.theme-option` · `font-size` | `frontend/src/styles/theme-foundation.css:498` `.theme-option` · `font-size` |
| `frontend/src/styles/feature-settings-layout.css:38` `.theme-option` · `font-weight` | `frontend/src/styles/theme-foundation.css:498` `.theme-option` · `font-weight` |
| `frontend/src/styles/feature-component-compat.css:45` `.theme-option:hover` · `background` | `frontend/src/styles/theme-foundation.css:512` `.theme-option:hover` · `background` |
| `frontend/src/styles/feature-settings-layout.css:47` `.theme-option.active` · `background` | `frontend/src/styles/theme-foundation.css:515` `.theme-option.active` · `background` |
| `frontend/src/styles/feature-settings-layout.css:47` `.theme-option.active` · `border-color` | `frontend/src/styles/theme-foundation.css:515` `.theme-option.active` · `border-color` |
| `frontend/src/styles/feature-settings-layout.css:47` `.theme-option.active` · `color` | `frontend/src/styles/theme-foundation.css:515` `.theme-option.active` · `color` |
| `frontend/src/styles/theme-foundation.css:484` `.auth-points span` · `display` | `frontend/src/styles/theme-auth.css:168` `.auth-points span` · `display` |
| `frontend/src/styles/theme-foundation.css:484` `.auth-points span` · `align-items` | `frontend/src/styles/theme-auth.css:168` `.auth-points span` · `align-items` |
| `frontend/src/styles/theme-foundation.css:484` `.auth-points span` · `gap` | `frontend/src/styles/theme-auth.css:168` `.auth-points span` · `gap` |
| `frontend/src/styles/theme-foundation.css:489` `.auth-points svg` · `color` | `frontend/src/styles/theme-auth.css:173` `.auth-points svg` · `color` |
| `frontend/src/styles/theme-auth.css:36` `.auth-mobile-brand` · `color` | `frontend/src/styles/theme-auth.css:192` `.auth-mobile-brand` · `color` |
| `frontend/src/styles/theme-onboarding.css:58` `.onboarding-card-foot` · `color` | `frontend/src/styles/theme-onboarding.css:97` `.onboarding-card-foot` · `color` |
| `frontend/src/styles/theme-onboarding.css:58` `.onboarding-card-foot` · `font-size` | `frontend/src/styles/theme-onboarding.css:97` `.onboarding-card-foot` · `font-size` |
| `frontend/src/styles/theme-onboarding.css:58` `.onboarding-card-foot` · `letter-spacing` | `frontend/src/styles/theme-onboarding.css:97` `.onboarding-card-foot` · `letter-spacing` |
| `frontend/src/styles/shell.css:5` `.app-shell` · `background` | `frontend/src/styles/theme-shell.css:3` `.app-shell` · `background` |
| `frontend/src/styles/shell.css:10` `.sidebar` · `background` | `frontend/src/styles/theme-shell.css:6` `.sidebar` · `background` |
| `frontend/src/styles/shell.css:10` `.sidebar` · `box-shadow` | `frontend/src/styles/theme-shell.css:6` `.sidebar` · `box-shadow` |
| `frontend/src/styles/shell.css:24` `.sidebar .brand` · `font-weight` | `frontend/src/styles/theme-shell.css:14` `.sidebar .brand` · `font-weight` |
| `frontend/src/styles/shell.css:24` `.sidebar .brand` · `letter-spacing` | `frontend/src/styles/theme-shell.css:14` `.sidebar .brand` · `letter-spacing` |
| `frontend/src/styles/shell.css:24` `.mobile-drawer .brand` · `font-weight` | `frontend/src/styles/theme-shell.css:14` `.mobile-drawer .brand` · `font-weight` |
| `frontend/src/styles/shell.css:24` `.mobile-drawer .brand` · `letter-spacing` | `frontend/src/styles/theme-shell.css:14` `.mobile-drawer .brand` · `letter-spacing` |
| `frontend/src/styles/base.css:189` `.mobile-brand` · `font-weight` | `frontend/src/styles/theme-shell.css:14` `.mobile-brand` · `font-weight` |
| `frontend/src/styles/theme-foundation.css:35` `.logo-mark` · `background` | `frontend/src/styles/theme-shell.css:21` `.logo-mark` · `background` |
| `frontend/src/styles/theme-foundation.css:35` `.logo-mark` · `color` | `frontend/src/styles/theme-shell.css:21` `.logo-mark` · `color` |
| `frontend/src/styles/shell.css:38` `.logo-mark` · `border-radius` | `frontend/src/styles/theme-shell.css:21` `.logo-mark` · `border-radius` |
| `frontend/src/styles/shell.css:38` `.logo-mark` · `box-shadow` | `frontend/src/styles/theme-shell.css:21` `.logo-mark` · `box-shadow` |
| `frontend/src/styles/shell.css:82` `.nav-section + .nav-section` · `margin-top` | `frontend/src/styles/theme-shell.css:27` `.nav-section + .nav-section` · `margin-top` |
| `frontend/src/styles/shell.css:85` `.nav-label` · `font-size` | `frontend/src/styles/theme-shell.css:30` `.nav-label` · `font-size` |
| `frontend/src/styles/shell.css:85` `.nav-label` · `letter-spacing` | `frontend/src/styles/theme-shell.css:30` `.nav-label` · `letter-spacing` |
| `frontend/src/styles/shell.css:96` `.nav-item` · `min-height` | `frontend/src/styles/theme-shell.css:34` `.nav-item` · `min-height` |
| `frontend/src/styles/shell.css:96` `.nav-item` · `border-radius` | `frontend/src/styles/theme-shell.css:34` `.nav-item` · `border-radius` |
| `frontend/src/styles/shell.css:96` `.nav-item` · `font-size` | `frontend/src/styles/theme-shell.css:34` `.nav-item` · `font-size` |
| `frontend/src/styles/shell.css:121` `.nav-item.active` · `color` | `frontend/src/styles/theme-shell.css:39` `.nav-item.active` · `color` |
| `frontend/src/styles/shell.css:121` `.nav-item.active` · `background` | `frontend/src/styles/theme-shell.css:39` `.nav-item.active` · `background` |
| `frontend/src/styles/shell.css:121` `.nav-item.active` · `border-color` | `frontend/src/styles/theme-shell.css:39` `.nav-item.active` · `border-color` |
| `frontend/src/styles/shell.css:130` `.nav-item.active .nav-icon` · `color` | `frontend/src/styles/theme-shell.css:44` `.nav-item.active .nav-icon` · `color` |
| `frontend/src/styles/shell.css:147` `.nav-count` · `border-radius` | `frontend/src/styles/theme-shell.css:47` `.nav-count` · `border-radius` |
| `frontend/src/styles/shell.css:168` `.sidebar-study-note` · `border-radius` | `frontend/src/styles/theme-shell.css:50` `.sidebar-study-note` · `border-radius` |
| `frontend/src/styles/shell.css:201` `.sidebar-footer` · `border-radius` | `frontend/src/styles/theme-shell.css:53` `.sidebar-footer` · `border-radius` |
| `frontend/src/styles/shell.css:74` `.sidebar-scroll` · `scrollbar-width` | `frontend/src/styles/theme-shell.css:56` `.sidebar-scroll` · `scrollbar-width` |
| `frontend/src/styles/shell.css:74` `.sidebar-scroll` · `scrollbar-color` | `frontend/src/styles/theme-shell.css:56` `.sidebar-scroll` · `scrollbar-color` |
| `frontend/src/styles/shell.css:305` `.topbar` · `min-height` | `frontend/src/styles/theme-shell.css:65` `.topbar` · `min-height` |
| `frontend/src/styles/shell.css:305` `.topbar` · `background` | `frontend/src/styles/theme-shell.css:65` `.topbar` · `background` |
| `frontend/src/styles/shell.css:305` `.topbar` · `border-bottom-color` | `frontend/src/styles/theme-shell.css:65` `.topbar` · `border-bottom-color` |
| `frontend/src/styles/base.css:60` `.page-heading h1` · `font-weight` | `frontend/src/styles/theme-shell.css:70` `.page-heading h1` · `font-weight` |
| `frontend/src/styles/shell.css:312` `.page-heading h1` · `letter-spacing` | `frontend/src/styles/theme-shell.css:70` `.page-heading h1` · `letter-spacing` |
| `frontend/src/styles/shell.css:324` `.search-field` · `border-radius` | `frontend/src/styles/theme-shell.css:75` `.search-field` · `border-radius` |
| `frontend/src/styles/shell.css:324` `.search-field` · `background` | `frontend/src/styles/theme-shell.css:75` `.search-field` · `background` |
| `frontend/src/styles/shell.css:324` `.search-field` · `border-color` | `frontend/src/styles/theme-shell.css:75` `.search-field` · `border-color` |
| `frontend/src/styles/shell.css:357` `.icon-button` · `border-radius` | `frontend/src/styles/theme-shell.css:75` `.icon-button` · `border-radius` |
| `frontend/src/styles/shell.css:357` `.icon-button` · `background` | `frontend/src/styles/theme-shell.css:75` `.icon-button` · `background` |
| `frontend/src/styles/shell.css:357` `.icon-button` · `border-color` | `frontend/src/styles/theme-shell.css:75` `.icon-button` · `border-color` |
| `frontend/src/styles/shell.css:387` `.mobile-menu-trigger` · `border-radius` | `frontend/src/styles/theme-shell.css:75` `.mobile-menu-trigger` · `border-radius` |
| `frontend/src/styles/shell.css:387` `.mobile-menu-trigger` · `background` | `frontend/src/styles/theme-shell.css:75` `.mobile-menu-trigger` · `background` |
| `frontend/src/styles/shell.css:367` `.icon-button:hover` · `background` | `frontend/src/styles/theme-shell.css:82` `.icon-button:hover` · `background` |
| `frontend/src/styles/shell.css:367` `.icon-button:hover` · `border-color` | `frontend/src/styles/theme-shell.css:82` `.icon-button:hover` · `border-color` |
| `frontend/src/styles/shell.css:347` `.global-search-results` · `border-color` | `frontend/src/styles/theme-shell.css:87` `.global-search-results` · `border-color` |
| `frontend/src/styles/shell.css:347` `.global-search-results` · `border-radius` | `frontend/src/styles/theme-shell.css:87` `.global-search-results` · `border-radius` |
| `frontend/src/styles/shell.css:347` `.global-search-results` · `background` | `frontend/src/styles/theme-shell.css:87` `.global-search-results` · `background` |
| `frontend/src/styles/shell.css:347` `.global-search-results` · `box-shadow` | `frontend/src/styles/theme-shell.css:87` `.global-search-results` · `box-shadow` |
| `frontend/src/styles/shell.css:527` `.mobile-drawer` · `background` | `frontend/src/styles/theme-shell.css:87` `.mobile-drawer` · `background` |
| `frontend/src/styles/shell.css:527` `.mobile-drawer` · `box-shadow` | `frontend/src/styles/theme-shell.css:87` `.mobile-drawer` · `box-shadow` |
| `frontend/src/styles/base.css:141` `.search-field` · `gap` | `frontend/src/styles/theme-shell.css:94` `.search-field` · `gap` |
| `frontend/src/styles/theme-shell.css:75` `.search-field` · `border-radius` | `frontend/src/styles/theme-shell.css:94` `.search-field` · `border-radius` |
| `frontend/src/styles/theme-shell.css:75` `.search-field` · `background` | `frontend/src/styles/theme-shell.css:94` `.search-field` · `background` |
| `frontend/src/styles/shell.css:324` `.search-field` · `box-shadow` | `frontend/src/styles/theme-shell.css:94` `.search-field` · `box-shadow` |
| `frontend/src/styles/base.css:152` `.search-field input` · `border` | `frontend/src/styles/theme-shell.css:105` `.search-field input` · `border` |
| `frontend/src/styles/base.css:152` `.search-field input` · `outline` | `frontend/src/styles/theme-shell.css:105` `.search-field input` · `outline` |
| `frontend/src/styles/shell.css:332` `.search-field input` · `color` | `frontend/src/styles/theme-shell.css:105` `.search-field input` · `color` |
| `frontend/src/styles/base.css:152` `.search-field input` · `background` | `frontend/src/styles/theme-shell.css:105` `.search-field input` · `background` |
| `frontend/src/styles/shell.css:337` `.search-field kbd` · `min-width` | `frontend/src/styles/theme-shell.css:119` `.search-field kbd` · `min-width` |
| `frontend/src/styles/base.css:161` `.search-field kbd` · `padding` | `frontend/src/styles/theme-shell.css:119` `.search-field kbd` · `padding` |
| `frontend/src/styles/shell.css:337` `.search-field kbd` · `border-radius` | `frontend/src/styles/theme-shell.css:119` `.search-field kbd` · `border-radius` |
| `frontend/src/styles/shell.css:337` `.search-field kbd` · `color` | `frontend/src/styles/theme-shell.css:119` `.search-field kbd` · `color` |
| `frontend/src/styles/shell.css:337` `.search-field kbd` · `background` | `frontend/src/styles/theme-shell.css:119` `.search-field kbd` · `background` |
| `frontend/src/styles/base.css:79` `.global-search-results` · `padding` | `frontend/src/styles/theme-shell.css:142` `.global-search-results` · `padding` |
| `frontend/src/styles/theme-shell.css:87` `.global-search-results` · `border-radius` | `frontend/src/styles/theme-shell.css:142` `.global-search-results` · `border-radius` |
| `frontend/src/styles/base.css:106` `.global-search-group > small` · `padding` | `frontend/src/styles/theme-shell.css:146` `.global-search-group > small` · `padding` |
| `frontend/src/styles/base.css:106` `.global-search-group > small` · `color` | `frontend/src/styles/theme-shell.css:146` `.global-search-group > small` · `color` |
| `frontend/src/styles/shell.css:353` `.global-search-group button` · `padding` | `frontend/src/styles/theme-shell.css:147` `.global-search-group button` · `padding` |
| `frontend/src/styles/shell.css:353` `.global-search-group button` · `border-radius` | `frontend/src/styles/theme-shell.css:147` `.global-search-group button` · `border-radius` |
| `frontend/src/styles/base.css:125` `.global-search-group button:hover` · `background` | `frontend/src/styles/theme-shell.css:148` `.global-search-group button:hover` · `background` |
| `frontend/src/styles/base.css:125` `.global-search-group button:focus-visible` · `background` | `frontend/src/styles/theme-shell.css:148` `.global-search-group button:focus-visible` · `background` |
| `frontend/src/styles/base.css:129` `.global-search-group button b` · `font-size` | `frontend/src/styles/theme-shell.css:150` `.global-search-group button b` · `font-size` |
| `frontend/src/styles/base.css:137` `.global-search-group button span` · `color` | `frontend/src/styles/theme-shell.css:151` `.global-search-group button span` · `color` |
| `frontend/src/styles/base.css:137` `.global-search-group button span` · `font-size` | `frontend/src/styles/theme-shell.css:151` `.global-search-group button span` · `font-size` |
| `frontend/src/styles/base.css:94` `.global-search-status` · `font-size` | `frontend/src/styles/theme-shell.css:152` `.global-search-status` · `font-size` |
| `frontend/src/styles/feature-auth-layout.css:41` `.mobile-nav` · `background` | `frontend/src/styles/theme-shell.css:180` `.mobile-nav` · `background` |
| `frontend/src/styles/feature-component-compat.css:354` `.mobile-nav` · `box-shadow` | `frontend/src/styles/theme-shell.css:180` `.mobile-nav` · `box-shadow` |
| `frontend/src/styles/feature-auth-layout.css:55` `.mobile-nav-item` · `border-radius` | `frontend/src/styles/theme-shell.css:185` `.mobile-nav-item` · `border-radius` |
| `frontend/src/styles/feature-auth-layout.css:74` `.mobile-nav-item.active` · `color` | `frontend/src/styles/theme-shell.css:188` `.mobile-nav-item.active` · `color` |
| `frontend/src/styles/feature-auth-layout.css:74` `.mobile-nav-item.active` · `background` | `frontend/src/styles/theme-shell.css:188` `.mobile-nav-item.active` · `background` |
| `frontend/src/styles/shell.css:512` `.mobile-drawer-layer` · `z-index` | `frontend/src/styles/theme-shell.css:197` `.mobile-drawer-layer` · `z-index` |
| `frontend/src/styles/shell.css:527` `.mobile-drawer` · `width` | `frontend/src/styles/theme-shell.css:198` `.mobile-drawer` · `width` |
| `frontend/src/styles/shell.css:527` `.mobile-drawer` · `overflow` | `frontend/src/styles/theme-shell.css:198` `.mobile-drawer` · `overflow` |
| `frontend/src/styles/theme-shell.css:87` `.mobile-drawer` · `border-radius` | `frontend/src/styles/theme-shell.css:198` `.mobile-drawer` · `border-radius` |
| `frontend/src/styles/theme-shell.css:87` `.mobile-drawer` · `background` | `frontend/src/styles/theme-shell.css:198` `.mobile-drawer` · `background` |
| `frontend/src/styles/shell.css:572` `.mobile-drawer .sidebar-bottom` · `margin-top` | `frontend/src/styles/theme-shell.css:212` `.mobile-drawer .sidebar-bottom` · `margin-top` |
| `frontend/src/styles/shell.css:572` `.mobile-drawer .sidebar-bottom` · `padding-top` | `frontend/src/styles/theme-shell.css:212` `.mobile-drawer .sidebar-bottom` · `padding-top` |
| `frontend/src/styles/shell.css:413` `.alert` · `border-radius` | `frontend/src/styles/theme-shell.css:213` `.alert` · `border-radius` |
| `frontend/src/styles/primitives.css:279` `.ui-alert` · `border-radius` | `frontend/src/styles/theme-shell.css:213` `.ui-alert` · `border-radius` |
| `frontend/src/styles/feature-auth-layout.css:110` `.sidebar` · `display` | `frontend/src/styles/theme-shell.css:283` `.sidebar` · `display !important` |
| `frontend/src/styles/shell.css:250` `.main-area` · `margin-left` | `frontend/src/styles/theme-shell.css:284` `.main-area` · `margin-left !important` |
| `frontend/src/styles/feature-auth-layout.css:253` `.topbar` · `min-height` | `frontend/src/styles/theme-shell.css:285` `.topbar` · `min-height` |
| `frontend/src/styles/feature-auth-layout.css:253` `.topbar` · `padding` | `frontend/src/styles/theme-shell.css:285` `.topbar` · `padding` |
| `frontend/src/styles/feature-auth-layout.css:260` `.content-area` · `padding` | `frontend/src/styles/theme-shell.css:415` `.content-area` · `padding` |
| `frontend/src/styles/primitives.css:2` `.ui-button` · `border-radius` | `frontend/src/styles/theme-shell.css:437` `.ui-button` · `border-radius` |
| `frontend/src/styles/primitives.css:2` `.ui-button` · `font-weight` | `frontend/src/styles/theme-shell.css:437` `.ui-button` · `font-weight` |
| `frontend/src/styles/primitives.css:31` `.ui-button-default` · `background` | `frontend/src/styles/theme-shell.css:441` `.ui-button-default` · `background` |
| `frontend/src/styles/primitives.css:31` `.ui-button-default` · `color` | `frontend/src/styles/theme-shell.css:441` `.ui-button-default` · `color` |
| `frontend/src/styles/primitives.css:31` `.ui-button-default` · `box-shadow` | `frontend/src/styles/theme-shell.css:441` `.ui-button-default` · `box-shadow` |
| `frontend/src/styles/primitives.css:36` `.ui-button-default:hover` · `background` | `frontend/src/styles/theme-shell.css:446` `.ui-button-default:hover` · `background` |
| `frontend/src/styles/primitives.css:36` `.ui-button-default:hover` · `box-shadow` | `frontend/src/styles/theme-shell.css:446` `.ui-button-default:hover` · `box-shadow` |
| `frontend/src/styles/primitives.css:48` `.ui-button-outline` · `border-color` | `frontend/src/styles/theme-shell.css:455` `.ui-button-outline` · `border-color` |
| `frontend/src/styles/primitives.css:100` `.ui-card` · `border-radius` | `frontend/src/styles/theme-shell.css:458` `.ui-card` · `border-radius` |
| `frontend/src/styles/primitives.css:100` `.ui-card` · `box-shadow` | `frontend/src/styles/theme-shell.css:458` `.ui-card` · `box-shadow` |
| `frontend/src/styles/primitives.css:110` `.ui-card-header` · `padding` | `frontend/src/styles/theme-shell.css:462` `.ui-card-header` · `padding` |
| `frontend/src/styles/primitives.css:127` `.ui-card-content` · `padding` | `frontend/src/styles/theme-shell.css:465` `.ui-card-content` · `padding` |
| `frontend/src/styles/primitives.css:175` `.ui-input` · `border-radius` | `frontend/src/styles/theme-shell.css:468` `.ui-input` · `border-radius` |
| `frontend/src/styles/primitives.css:175` `.ui-textarea` · `border-radius` | `frontend/src/styles/theme-shell.css:468` `.ui-textarea` · `border-radius` |
| `frontend/src/styles/theme-foundation.css:318` `.ui-select` · `border-radius` | `frontend/src/styles/theme-shell.css:468` `.ui-select` · `border-radius` |
| `frontend/src/styles/feature-component-compat.css:96` `select` · `border-radius` | `frontend/src/styles/theme-shell.css:468` `select` · `border-radius` |
| `frontend/src/styles/feature-component-compat.css:96` `textarea` · `border-radius` | `frontend/src/styles/theme-shell.css:468` `textarea` · `border-radius` |
| `frontend/src/styles/theme-foundation.css:312` `.ui-select-wrap` · `position` | `frontend/src/styles/theme-shell.css:476` `.ui-select-wrap` · `position` |
| `frontend/src/styles/theme-foundation.css:312` `.ui-select-wrap` · `display` | `frontend/src/styles/theme-shell.css:476` `.ui-select-wrap` · `display` |
| `frontend/src/styles/theme-foundation.css:312` `.ui-select-wrap` · `width` | `frontend/src/styles/theme-shell.css:476` `.ui-select-wrap` · `width` |
| `frontend/src/styles/theme-foundation.css:330` `.ui-select-chevron` · `color` | `frontend/src/styles/theme-shell.css:501` `.ui-select-chevron` · `color` |
| `frontend/src/styles/primitives.css:136` `.ui-badge` · `border-radius` | `frontend/src/styles/theme-shell.css:540` `.ui-badge` · `border-radius` |
| `frontend/src/styles/primitives.css:264` `.ui-progress` · `border-radius` | `frontend/src/styles/theme-shell.css:543` `.ui-progress` · `border-radius` |
| `frontend/src/styles/primitives.css:272` `.ui-progress-indicator` · `border-radius` | `frontend/src/styles/theme-shell.css:543` `.ui-progress-indicator` · `border-radius` |
| `frontend/src/styles/theme-foundation.css:15` `.btn` · `border-radius` | `frontend/src/styles/theme-shell.css:549` `.btn` · `border-radius` |
| `frontend/src/styles/theme-foundation.css:19` `.btn-primary` · `border-color` | `frontend/src/styles/theme-shell.css:552` `.btn-primary` · `border-color` |
| `frontend/src/styles/theme-foundation.css:19` `.btn-primary` · `background` | `frontend/src/styles/theme-shell.css:552` `.btn-primary` · `background` |
| `frontend/src/styles/theme-foundation.css:19` `.btn-primary` · `color` | `frontend/src/styles/theme-shell.css:552` `.btn-primary` · `color` |
| `frontend/src/styles/theme-foundation.css:25` `.btn-primary:hover` · `background` | `frontend/src/styles/theme-shell.css:557` `.btn-primary:hover` · `background` |
| `frontend/src/styles/base.css:282` `.btn-quiet` · `background` | `frontend/src/styles/theme-shell.css:561` `.btn-quiet` · `background` |
| `frontend/src/styles/base.css:282` `.btn-quiet` · `color` | `frontend/src/styles/theme-shell.css:561` `.btn-quiet` · `color` |
| `frontend/src/styles/feature-component-compat.css:281` `.btn-danger` · `background` | `frontend/src/styles/theme-shell.css:569` `.btn-danger` · `background` |
| `frontend/src/styles/feature-component-compat.css:281` `.btn-danger` · `color` | `frontend/src/styles/theme-shell.css:569` `.btn-danger` · `color` |
| `frontend/src/styles/shell.css:260` `.sidebar-is-collapsed .brand-row` · `justify-content` | `frontend/src/styles/theme-dashboard.css:741` `.sidebar-is-collapsed .brand-row` · `justify-content` |
| `frontend/src/styles/theme-foundation.css:300` `.sidebar-is-collapsed .sidebar-collapse-button` · `display` | `frontend/src/styles/theme-dashboard.css:744` `.sidebar-is-collapsed .sidebar-collapse-button` · `display` |
| `frontend/src/styles/theme-foundation.css:300` `.sidebar-is-collapsed .sidebar-collapse-button` · `position` | `frontend/src/styles/theme-dashboard.css:744` `.sidebar-is-collapsed .sidebar-collapse-button` · `position` |
| `frontend/src/styles/theme-foundation.css:300` `.sidebar-is-collapsed .sidebar-collapse-button` · `top` | `frontend/src/styles/theme-dashboard.css:744` `.sidebar-is-collapsed .sidebar-collapse-button` · `top` |
| `frontend/src/styles/theme-foundation.css:300` `.sidebar-is-collapsed .sidebar-collapse-button` · `right` | `frontend/src/styles/theme-dashboard.css:744` `.sidebar-is-collapsed .sidebar-collapse-button` · `right` |
| `frontend/src/styles/theme-foundation.css:300` `.sidebar-is-collapsed .sidebar-collapse-button` · `width` | `frontend/src/styles/theme-dashboard.css:744` `.sidebar-is-collapsed .sidebar-collapse-button` · `width` |
| `frontend/src/styles/theme-foundation.css:300` `.sidebar-is-collapsed .sidebar-collapse-button` · `height` | `frontend/src/styles/theme-dashboard.css:744` `.sidebar-is-collapsed .sidebar-collapse-button` · `height` |
| `frontend/src/styles/theme-foundation.css:300` `.sidebar-is-collapsed .sidebar-collapse-button` · `padding` | `frontend/src/styles/theme-dashboard.css:744` `.sidebar-is-collapsed .sidebar-collapse-button` · `padding` |
| `frontend/src/styles/theme-foundation.css:300` `.sidebar-is-collapsed .sidebar-collapse-button` · `border-radius` | `frontend/src/styles/theme-dashboard.css:744` `.sidebar-is-collapsed .sidebar-collapse-button` · `border-radius` |
| `frontend/src/styles/theme-shell.css:526` `.ui-select-option` · `min-height` | `frontend/src/styles/theme-page-polish.css:99` `.ui-select-option` · `min-height` |
| `frontend/src/styles/theme-shell.css:527` `.ui-select-option:focus-visible` · `outline` | `frontend/src/styles/theme-page-polish.css:100` `.ui-select-option:focus-visible` · `outline` |
| `frontend/src/styles/theme-dashboard.css:8` `.ad-welcome` · `display` | `frontend/src/styles/theme-dashboard-widgets.css:21` `.ad-welcome` · `display` |
| `frontend/src/styles/theme-dashboard.css:8` `.ad-welcome` · `grid-template-columns` | `frontend/src/styles/theme-dashboard-widgets.css:21` `.ad-welcome` · `grid-template-columns` |
| `frontend/src/styles/theme-dashboard.css:8` `.ad-welcome` · `align-items` | `frontend/src/styles/theme-dashboard-widgets.css:21` `.ad-welcome` · `align-items` |
| `frontend/src/styles/theme-dashboard.css:8` `.ad-welcome` · `gap` | `frontend/src/styles/theme-dashboard-widgets.css:21` `.ad-welcome` · `gap` |
| `frontend/src/styles/theme-dashboard.css:8` `.ad-welcome` · `padding` | `frontend/src/styles/theme-dashboard-widgets.css:21` `.ad-welcome` · `padding` |
| `frontend/src/styles/theme-dashboard.css:8` `.ad-welcome` · `border-radius` | `frontend/src/styles/theme-dashboard-widgets.css:21` `.ad-welcome` · `border-radius` |
| `frontend/src/styles/theme-dashboard.css:8` `.ad-welcome` · `background` | `frontend/src/styles/theme-dashboard-widgets.css:21` `.ad-welcome` · `background` |
| `frontend/src/styles/theme-dashboard.css:61` `.ad-welcome h2` · `max-width` | `frontend/src/styles/theme-dashboard-widgets.css:40` `.ad-welcome h2` · `max-width` |
| `frontend/src/styles/theme-dashboard.css:61` `.ad-welcome h2` · `font-size` | `frontend/src/styles/theme-dashboard-widgets.css:40` `.ad-welcome h2` · `font-size` |
| `frontend/src/styles/theme-dashboard.css:61` `.ad-welcome h2` · `letter-spacing` | `frontend/src/styles/theme-dashboard-widgets.css:40` `.ad-welcome h2` · `letter-spacing` |
| `frontend/src/styles/theme-dashboard.css:61` `.ad-welcome h2` · `line-height` | `frontend/src/styles/theme-dashboard-widgets.css:40` `.ad-welcome h2` · `line-height` |
| `frontend/src/styles/theme-dashboard.css:70` `.ad-welcome-description` · `max-width` | `frontend/src/styles/theme-dashboard-widgets.css:47` `.ad-welcome-description` · `max-width` |
| `frontend/src/styles/theme-dashboard.css:70` `.ad-welcome-description` · `color` | `frontend/src/styles/theme-dashboard-widgets.css:47` `.ad-welcome-description` · `color` |
| `frontend/src/styles/theme-dashboard.css:70` `.ad-welcome-description` · `font-size` | `frontend/src/styles/theme-dashboard-widgets.css:47` `.ad-welcome-description` · `font-size` |
| `frontend/src/styles/theme-dashboard.css:70` `.ad-welcome-description` · `line-height` | `frontend/src/styles/theme-dashboard-widgets.css:47` `.ad-welcome-description` · `line-height` |
| `frontend/src/styles/theme-dashboard.css:77` `.ad-welcome-actions` · `gap` | `frontend/src/styles/theme-dashboard-widgets.css:54` `.ad-welcome-actions` · `gap` |
| `frontend/src/styles/theme-dashboard.css:77` `.ad-welcome-actions` · `margin-top` | `frontend/src/styles/theme-dashboard-widgets.css:54` `.ad-welcome-actions` · `margin-top` |
| `frontend/src/styles/theme-dashboard.css:83` `.ad-welcome-actions .ui-button-ghost` · `color` | `frontend/src/styles/theme-dashboard-widgets.css:62` `.ad-welcome-actions .ui-button-ghost` · `color` |
| `frontend/src/styles/theme-dashboard.css:265` `.ad-pyq-section` · `padding` | `frontend/src/styles/theme-dashboard-widgets.css:124` `.ad-pyq-section` · `padding` |
| `frontend/src/styles/theme-dashboard.css:265` `.ad-pyq-section` · `border` | `frontend/src/styles/theme-dashboard-widgets.css:124` `.ad-pyq-section` · `border` |
| `frontend/src/styles/theme-dashboard.css:265` `.ad-pyq-section` · `border-radius` | `frontend/src/styles/theme-dashboard-widgets.css:124` `.ad-pyq-section` · `border-radius` |
| `frontend/src/styles/theme-dashboard.css:265` `.ad-pyq-section` · `background` | `frontend/src/styles/theme-dashboard-widgets.css:124` `.ad-pyq-section` · `background` |
| `frontend/src/styles/theme-dashboard.css:581` `.ad-pyq-card` · `background` | `frontend/src/styles/theme-dashboard-widgets.css:130` `.ad-pyq-card` · `background` |
| `frontend/src/styles/theme-dashboard.css:676` `.ad-pyq-empty` · `background` | `frontend/src/styles/theme-dashboard-widgets.css:130` `.ad-pyq-empty` · `background` |
| `frontend/src/styles/theme-page-polish.css:191` `.ad-pyq-section` · `padding` | `frontend/src/styles/theme-dashboard-widgets.css:141` `.ad-pyq-section` · `padding` |
| `frontend/src/styles/theme-deadlines.css:33` `.deadline-add-button` · `color` | `frontend/src/styles/theme-deadlines.css:52` `.deadline-add-button` · `color` |
| `frontend/src/styles/theme-deadlines.css:33` `.deadline-add-button` · `background` | `frontend/src/styles/theme-deadlines.css:52` `.deadline-add-button` · `background` |
| `frontend/src/styles/theme-deadlines.css:449` `.is-done .deadline-copy b` · `text-decoration` | `frontend/src/styles/theme-deadlines.css:453` `.is-done .deadline-copy b` · `text-decoration` |
| `frontend/src/styles/theme-deadlines.css:449` `.is-done .deadline-copy b` · `color` | `frontend/src/styles/theme-deadlines.css:453` `.is-done .deadline-copy b` · `color` |
| `frontend/src/styles/theme-deadlines.css:341` `.deadline-form` · `padding` | `frontend/src/styles/theme-deadlines.css:457` `.deadline-form` · `padding` |
| `frontend/src/styles/theme-deadlines.css:356` `.deadline-date` · `width` | `frontend/src/styles/theme-deadlines.css:460` `.deadline-date` · `width` |
| `frontend/src/styles/theme-deadlines.css:356` `.deadline-date` · `flex` | `frontend/src/styles/theme-deadlines.css:460` `.deadline-date` · `flex` |
| `frontend/src/styles/theme-deadlines.css:356` `.deadline-date` · `display` | `frontend/src/styles/theme-deadlines.css:460` `.deadline-date` · `display` |
| `frontend/src/styles/theme-deadlines.css:356` `.deadline-date` · `justify-items` | `frontend/src/styles/theme-deadlines.css:460` `.deadline-date` · `justify-items` |
| `frontend/src/styles/theme-deadlines.css:356` `.deadline-date` · `gap` | `frontend/src/styles/theme-deadlines.css:460` `.deadline-date` · `gap` |
| `frontend/src/styles/theme-deadlines.css:356` `.deadline-date` · `padding` | `frontend/src/styles/theme-deadlines.css:460` `.deadline-date` · `padding` |
| `frontend/src/styles/theme-deadlines.css:356` `.deadline-date` · `border-radius` | `frontend/src/styles/theme-deadlines.css:460` `.deadline-date` · `border-radius` |
| `frontend/src/styles/theme-deadlines.css:356` `.deadline-date` · `background` | `frontend/src/styles/theme-deadlines.css:460` `.deadline-date` · `background` |
| `frontend/src/styles/theme-deadlines.css:366` `.deadline-date b` · `font-size` | `frontend/src/styles/theme-deadlines.css:470` `.deadline-date b` · `font-size` |
| `frontend/src/styles/theme-deadlines.css:369` `.deadline-copy b` · `font-size` | `frontend/src/styles/theme-deadlines.css:473` `.deadline-copy b` · `font-size` |
| `frontend/src/styles/theme-deadlines.css:369` `.deadline-copy b` · `overflow-wrap` | `frontend/src/styles/theme-deadlines.css:473` `.deadline-copy b` · `overflow-wrap` |
| `frontend/src/styles/theme-deadlines.css:373` `.deadline-status` · `font-size` | `frontend/src/styles/theme-deadlines.css:477` `.deadline-status` · `font-size` |
| `frontend/src/styles/theme-deadlines.css:373` `.deadline-status` · `font-weight` | `frontend/src/styles/theme-deadlines.css:477` `.deadline-status` · `font-weight` |
| `frontend/src/styles/theme-deadlines.css:373` `.deadline-status` · `color` | `frontend/src/styles/theme-deadlines.css:477` `.deadline-status` · `color` |
| `frontend/src/styles/theme-deadlines.css:373` `.deadline-status` · `white-space` | `frontend/src/styles/theme-deadlines.css:477` `.deadline-status` · `white-space` |
| `frontend/src/styles/theme-deadlines.css:379` `.deadline-status.soon` · `color` | `frontend/src/styles/theme-deadlines.css:483` `.deadline-status.soon` · `color` |
| `frontend/src/styles/theme-deadlines.css:382` `.deadline-summary-strip > div` · `display` | `frontend/src/styles/theme-deadlines.css:486` `.deadline-summary-strip > div` · `display` |
| `frontend/src/styles/theme-deadlines.css:382` `.deadline-summary-strip > div` · `gap` | `frontend/src/styles/theme-deadlines.css:486` `.deadline-summary-strip > div` · `gap` |
| `frontend/src/styles/theme-deadlines.css:382` `.deadline-summary-strip > div` · `padding` | `frontend/src/styles/theme-deadlines.css:486` `.deadline-summary-strip > div` · `padding` |
| `frontend/src/styles/theme-deadlines.css:382` `.deadline-summary-strip > div` · `border` | `frontend/src/styles/theme-deadlines.css:486` `.deadline-summary-strip > div` · `border` |
| `frontend/src/styles/theme-deadlines.css:382` `.deadline-summary-strip > div` · `border-radius` | `frontend/src/styles/theme-deadlines.css:486` `.deadline-summary-strip > div` · `border-radius` |
| `frontend/src/styles/theme-deadlines.css:382` `.deadline-summary-strip > div` · `background` | `frontend/src/styles/theme-deadlines.css:486` `.deadline-summary-strip > div` · `background` |
| `frontend/src/styles/theme-deadlines.css:390` `.deadline-summary-strip span` · `color` | `frontend/src/styles/theme-deadlines.css:494` `.deadline-summary-strip span` · `color` |
| `frontend/src/styles/theme-deadlines.css:390` `.deadline-summary-strip span` · `font-size` | `frontend/src/styles/theme-deadlines.css:494` `.deadline-summary-strip span` · `font-size` |
| `frontend/src/styles/theme-deadlines.css:390` `.deadline-summary-strip span` · `font-weight` | `frontend/src/styles/theme-deadlines.css:494` `.deadline-summary-strip span` · `font-weight` |
| `frontend/src/styles/theme-deadlines.css:395` `.deadline-calendar-layout` · `display` | `frontend/src/styles/theme-deadlines.css:499` `.deadline-calendar-layout` · `display` |
| `frontend/src/styles/theme-deadlines.css:395` `.deadline-calendar-layout` · `grid-template-columns` | `frontend/src/styles/theme-deadlines.css:499` `.deadline-calendar-layout` · `grid-template-columns` |
| `frontend/src/styles/theme-deadlines.css:395` `.deadline-calendar-layout` · `border-top` | `frontend/src/styles/theme-deadlines.css:499` `.deadline-calendar-layout` · `border-top` |
| `frontend/src/styles/theme-deadlines.css:400` `.deadline-month-heading` · `display` | `frontend/src/styles/theme-deadlines.css:504` `.deadline-month-heading` · `display` |
| `frontend/src/styles/theme-deadlines.css:400` `.deadline-month-heading` · `align-items` | `frontend/src/styles/theme-deadlines.css:504` `.deadline-month-heading` · `align-items` |
| `frontend/src/styles/theme-deadlines.css:400` `.deadline-month-heading > div` · `display` | `frontend/src/styles/theme-deadlines.css:504` `.deadline-month-heading > div` · `display` |
| `frontend/src/styles/theme-deadlines.css:400` `.deadline-month-heading > div` · `align-items` | `frontend/src/styles/theme-deadlines.css:504` `.deadline-month-heading > div` · `align-items` |
| `frontend/src/styles/theme-deadlines.css:400` `.deadline-month-actions` · `display` | `frontend/src/styles/theme-deadlines.css:504` `.deadline-month-actions` · `display` |
| `frontend/src/styles/theme-deadlines.css:400` `.deadline-month-actions` · `align-items` | `frontend/src/styles/theme-deadlines.css:504` `.deadline-month-actions` · `align-items` |
| `frontend/src/styles/theme-deadlines.css:406` `.deadline-month-heading > div:first-child` · `gap` | `frontend/src/styles/theme-deadlines.css:510` `.deadline-month-heading > div:first-child` · `gap` |
| `frontend/src/styles/theme-deadlines.css:406` `.deadline-month-heading > div:first-child` · `color` | `frontend/src/styles/theme-deadlines.css:510` `.deadline-month-heading > div:first-child` · `color` |
| `frontend/src/styles/theme-deadlines.css:410` `.deadline-month-actions` · `gap` | `frontend/src/styles/theme-deadlines.css:514` `.deadline-month-actions` · `gap` |
| `frontend/src/styles/theme-deadlines.css:413` `.deadline-calendar-grid` · `display` | `frontend/src/styles/theme-deadlines.css:517` `.deadline-calendar-grid` · `display` |
| `frontend/src/styles/theme-deadlines.css:413` `.deadline-calendar-grid` · `grid-template-columns` | `frontend/src/styles/theme-deadlines.css:517` `.deadline-calendar-grid` · `grid-template-columns` |
| `frontend/src/styles/theme-deadlines.css:413` `.deadline-calendar-grid` · `gap` | `frontend/src/styles/theme-deadlines.css:517` `.deadline-calendar-grid` · `gap` |
| `frontend/src/styles/theme-deadlines.css:418` `.deadline-calendar-day.outside-month` · `color` | `frontend/src/styles/theme-deadlines.css:535` `.deadline-calendar-day.outside-month` · `color` |
| `frontend/src/styles/theme-deadlines.css:418` `.deadline-calendar-day.outside-month` · `opacity` | `frontend/src/styles/theme-deadlines.css:535` `.deadline-calendar-day.outside-month` · `opacity` |
| `frontend/src/styles/theme-deadlines.css:422` `.deadline-calendar-day.is-selected` · `background` | `frontend/src/styles/theme-deadlines.css:539` `.deadline-calendar-day.is-selected` · `background` |
| `frontend/src/styles/theme-deadlines.css:422` `.deadline-calendar-day.is-selected` · `color` | `frontend/src/styles/theme-deadlines.css:539` `.deadline-calendar-day.is-selected` · `color` |
| `frontend/src/styles/theme-deadlines.css:426` `.deadline-calendar-day i` · `position` | `frontend/src/styles/theme-deadlines.css:543` `.deadline-calendar-day i` · `position` |
| `frontend/src/styles/theme-deadlines.css:426` `.deadline-calendar-day i` · `bottom` | `frontend/src/styles/theme-deadlines.css:543` `.deadline-calendar-day i` · `bottom` |
| `frontend/src/styles/theme-deadlines.css:426` `.deadline-calendar-day i` · `width` | `frontend/src/styles/theme-deadlines.css:543` `.deadline-calendar-day i` · `width` |
| `frontend/src/styles/theme-deadlines.css:426` `.deadline-calendar-day i` · `height` | `frontend/src/styles/theme-deadlines.css:543` `.deadline-calendar-day i` · `height` |
| `frontend/src/styles/theme-deadlines.css:426` `.deadline-calendar-day i` · `border-radius` | `frontend/src/styles/theme-deadlines.css:543` `.deadline-calendar-day i` · `border-radius` |
| `frontend/src/styles/theme-deadlines.css:426` `.deadline-calendar-day i` · `background` | `frontend/src/styles/theme-deadlines.css:543` `.deadline-calendar-day i` · `background` |
| `frontend/src/styles/theme-deadlines.css:434` `.deadline-agenda-heading` · `display` | `frontend/src/styles/theme-deadlines.css:561` `.deadline-agenda-heading` · `display` |
| `frontend/src/styles/theme-deadlines.css:434` `.deadline-agenda-heading` · `justify-content` | `frontend/src/styles/theme-deadlines.css:561` `.deadline-agenda-heading` · `justify-content` |
| `frontend/src/styles/theme-deadlines.css:434` `.deadline-agenda-heading` · `align-items` | `frontend/src/styles/theme-deadlines.css:561` `.deadline-agenda-heading` · `align-items` |
| `frontend/src/styles/theme-deadlines.css:434` `.deadline-agenda-heading` · `gap` | `frontend/src/styles/theme-deadlines.css:561` `.deadline-agenda-heading` · `gap` |
| `frontend/src/styles/theme-deadlines.css:434` `.deadline-agenda-heading` · `min-height` | `frontend/src/styles/theme-deadlines.css:561` `.deadline-agenda-heading` · `min-height` |
| `frontend/src/styles/theme-deadlines.css:434` `.deadline-agenda-heading` · `margin-bottom` | `frontend/src/styles/theme-deadlines.css:561` `.deadline-agenda-heading` · `margin-bottom` |
| `frontend/src/styles/theme-deadlines.css:442` `.deadline-agenda-heading small` · `color` | `frontend/src/styles/theme-deadlines.css:569` `.deadline-agenda-heading small` · `color` |
| `frontend/src/styles/theme-deadlines.css:442` `.deadline-agenda-heading small` · `font-size` | `frontend/src/styles/theme-deadlines.css:569` `.deadline-agenda-heading small` · `font-size` |
| `frontend/src/styles/theme-deadlines.css:446` `.deadline-day-agenda .empty-state` · `padding` | `frontend/src/styles/theme-deadlines.css:573` `.deadline-day-agenda .empty-state` · `padding` |
| `frontend/src/styles/theme-deadlines.css:344` `.deadline-row` · `transition` | `frontend/src/styles/theme-deadlines.css:582` `.deadline-row` · `transition` |
| `frontend/src/styles/theme-deadlines.css:344` `.deadline-row` · `border-radius` | `frontend/src/styles/theme-deadlines.css:587` `.deadline-row` · `border-radius` |
| `frontend/src/styles/theme-deadlines.css:344` `.deadline-row` · `padding` | `frontend/src/styles/theme-deadlines.css:590` `.deadline-row` · `padding` |
| `frontend/src/styles/theme-deadlines.css:344` `.deadline-row` · `background` | `frontend/src/styles/theme-deadlines.css:590` `.deadline-row` · `background` |
| `frontend/src/styles/theme-deadlines.css:344` `.deadline-row` · `border` | `frontend/src/styles/theme-deadlines.css:590` `.deadline-row` · `border` |
| `frontend/src/styles/theme-deadlines.css:353` `.deadline-row:hover` · `border-color` | `frontend/src/styles/theme-deadlines.css:595` `.deadline-row:hover` · `border-color` |
| `frontend/src/styles/theme-foundation.css:2` `.subject-list-panel` · `border-radius` | `frontend/src/styles/page-syllabus.css:55` `.subject-list-panel` · `border-radius` |
| `frontend/src/styles/theme-foundation.css:2` `.subject-list-panel` · `background` | `frontend/src/styles/page-syllabus.css:55` `.subject-list-panel` · `background` |
| `frontend/src/styles/theme-foundation.css:2` `.subject-list-panel` · `box-shadow` | `frontend/src/styles/page-syllabus.css:55` `.subject-list-panel` · `box-shadow` |
| `frontend/src/styles/theme-foundation.css:2` `.syllabus-panel` · `border-radius` | `frontend/src/styles/page-syllabus.css:237` `.syllabus-panel` · `border-radius` |
| `frontend/src/styles/theme-foundation.css:2` `.syllabus-panel` · `background` | `frontend/src/styles/page-syllabus.css:237` `.syllabus-panel` · `background` |
| `frontend/src/styles/theme-foundation.css:2` `.syllabus-panel` · `box-shadow` | `frontend/src/styles/page-syllabus.css:237` `.syllabus-panel` · `box-shadow` |
| `frontend/src/styles/page-pyqs.css:33` `.pyq-category-switch` · `flex` | `frontend/src/styles/page-pyqs.css:57` `.pyq-category-switch` · `flex` |
| `frontend/src/styles/page-pyqs.css:180` `.pyq-mark-label` · `color` | `frontend/src/styles/page-pyqs.css:192` `.pyq-mark-label` · `color` |
| `frontend/src/styles/page-pyqs.css:180` `.pyq-mark-label` · `background` | `frontend/src/styles/page-pyqs.css:192` `.pyq-mark-label` · `background` |
| `frontend/src/index.css:15` `:root` · `font-family` | `frontend/src/styles/tokens.css:2` `:root` · `font-family` |

- Exact duplicate rules selected for removal in preview: 36
## Preview files

Changes applied to the source stylesheets. The candidate preview copies are saved under `frontend/.css-step1-preview`.

