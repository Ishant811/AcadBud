import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = file => readFileSync(new URL('../'+file,import.meta.url),'utf8');
const foundation=read('styles/workspace-foundation.css').replace(/\s+/g, ' '),features=read('styles/workspace-features.css').replace(/\s+/g, ' '),reference=read('styles/workspace-design.css');

test('mobile syllabus navigation and panels use a single column',()=>{
 assert.match(reference,/@media\s*\(max-width:\s*760px\)/);assert.match(reference,/\.ab-course-workspace\s*\{[^}]*grid-template-columns:\s*1fr/s);assert.match(features,/\.fresh-topic-work-actions \{ flex-direction: column;/);assert.match(foundation,/\.ab-shell, \.ab-shell\.is-compact \{ display: block;/);
});
test('question workspaces stack without introducing horizontal scrolling',()=>{
 assert.match(features,/\.fresh-question-workspace \{ grid-template-columns: 1fr;/);assert.match(features,/\.fresh-question-sidebar \{ grid-template-columns: 1fr;/);assert.match(features,/\.fresh-question-text[^}]*overflow-wrap: anywhere/s);assert.doesNotMatch(foundation+features,/overflow-x:\s*(?:auto|scroll)/);
});
test('narrow screens retain touch controls and labelled data records',()=>{
 assert.match(foundation,/\.ab-mobile-drawer \.ab-navigation-link[^}]*min-height: 44px/s);assert.match(features,/\.fresh-quiz-number-grid button \{[^}]*min-height: 41px/s);assert.match(features,/content: attr\(data-label\)/);for(const file of ['features/admin/platform/InstitutionsSection.jsx','features/admin/CollegeAdminPage.jsx','features/classroom/FacultyAssessments.jsx'])assert.ok(read(file).includes('data-label='));
});
