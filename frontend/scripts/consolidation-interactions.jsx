import assert from "node:assert/strict";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import WorkspacePageRoutes from "../src/app/WorkspacePageRoutes.jsx";

export async function checkConsolidationInteractions({ root, dom, client }) {
  const noop = async () => {};
  const base = {
    user: { id: 1, email: "architecture@example.test" }, context: {}, subjects: [], progress: [],
    deadlines: [], studyPlan: [], announcements: [], dashboard: {},
    selectedSubjectId: "", selectedTopicId: "", setSelectedSubjectId() {}, setSelectedTopicId() {},
    setPage() {}, retryCatalogue: noop, retrySyllabus: noop, retryFrequency: noop, loadProgress: noop,
    setFrequencyYears() {}, retrySubjectOptions: noop, retryQuestions: noop,
  };
  let routeId = 0;
  function button(label, scope = document) {
    const result = [...scope.querySelectorAll("button")].find((item) => (item.getAttribute("aria-label") || item.textContent).replace(/\s+/g, " ").trim() === label);
    assert.ok(result, `Expected consolidated screen action: ${label}`);
    return result;
  }
  const click = async (label, scope) => act(async () => button(label, scope).click());
  async function route(path, workspace, selector) {
    await act(async () => root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter key={++routeId} initialEntries={[path]}>
          <WorkspacePageRoutes workspace={{ ...base, ...workspace }} />
        </MemoryRouter>
      </QueryClientProvider>,
    ));
    for (let index = 0; index < 10 && !document.querySelector(selector); index++) {
      await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
    }
    assert.ok(document.querySelector(selector), `Real route rendered: ${path}`);
  }

  const savedSelections = [];
  let failSelection = true;
  await route("/subjects", {
    page: "subjects", versionedSyllabus: { subjects: [], selection_required: true },
    subjectOptions: {
      semester_offering_id: 1, semester: 1, academic_year: "2026-2027", can_select: true,
      selected_version_subject_ids: [101],
      subjects: [
        { version_subject_id: 101, name: "Alternative A", choice_group: "choice", credits: 4 },
        { version_subject_id: 102, name: "Alternative B", choice_group: "choice", credits: 4 },
        { version_subject_id: 103, name: "Prior semester option", blocked_by_previous_choice: true, credits: 4 },
      ],
    },
    saveSubjectSelection: async (ids) => { savedSelections.push(ids); if (failSelection) throw new Error("Selection fixture offline"); },
  }, ".fresh-subject-manager");
  const choices = [...document.querySelectorAll('.fresh-subject-manager input[type="checkbox"]')];
  assert.equal(choices[0].checked, true);
  assert.equal(choices[2].disabled, true);
  await act(async () => choices[1].click());
  assert.equal(choices[0].checked, false, "Choosing an alternative removes its mutually exclusive option");
  assert.equal(choices[1].checked, true);
  await click("Save my subjects");
  assert.match(document.querySelector(".fresh-subject-manager").textContent, /Selection fixture offline/);
  assert.equal(choices[1].checked, true, "Failed saves retain the chosen alternative");
  failSelection = false;
  await click("Save my subjects");
  assert.deepEqual(savedSelections, [[102], [102]]);
  assert.equal(document.querySelector(".fresh-subject-manager"), null);
  assert.match(document.body.textContent, /Your subject list has been updated/);

  const topic = { id: 11, name: "Topic fixture", code: "T1" };
  const subject = { id: 1, name: "Subject fixture", units: [{ id: 2, number: 1, title: "Unit fixture", topics: [topic] }] };
  const sample = { id: 21, topic_id: 11, question_no: "2(a)", marks: 7, exam_year: 2025, question_text: "Route question fixture", answer_text: "Protected fixture answer", correct_option_keys: ["B"] };
  await route("/papers/1/11", {
    page: "papers", subjects: [subject], topicRows: [topic], paperCategory: "pyq", workspaceApi: { practiceAttempts: { list: async () => ({ items: [] }) } }, selectedSubjectId: "1", selectedTopicId: "11", syllabus: subject,
    questionBankApi: { browse: async () => ({items:[sample],total:1}), publishedPapers: async () => [{id:9,title:"Physics final",mapped:1,reviewed:2}] },
    bookmarks: [], practiceHistory: [], toggleBookmark: noop, loadAnswer: noop,
  }, '.qb-reader');
  assert.match(document.body.textContent, /Route question fixture/);
  assert.doesNotMatch(document.body.textContent, /Protected fixture answer/);
  await click("Practise these questions");
  assert.match(document.body.textContent, /Question 1 of 1/);
  await click("Back to results");
  await click("By paper");
  await act(async () => new Promise((resolve) => setTimeout(resolve, 30)));
  assert.match(document.body.textContent, /Physics final/);

  const paper = {id:9, title:"Physics final", issuer:"Fixture University", paper_code:"P9", session:"2026", revision:0, rows:[]};
  const reviewed = {...paper, revision:1, fingerprint:"reviewed-fixture", rows:[
    {row:2,reference:"2(a)",text:"Find the wavelength.",status:"ready"},
    {row:3,reference:"2(b)",text:"Explain the observation.",status:"error",error:"Unknown topic code"},
  ]};
  let publication;
  await route("/question-bank", {
    page:"question-bank", context:{can_manage_question_bank:true},
    questionBankApi:{
      listSubjects: async () => [], studioPapers:async () => [paper], paperDraft:async () => paper,
      stagePaper:async (id, revision, file) => {
        assert.deepEqual([id, revision, file.name], [9,0,"physics.csv"]);
        return reviewed;
      },
      publishPaper:async (id, body) => {
        assert.equal(id,9);
        publication=body;
        return {...reviewed,revision:2,rows:[{...reviewed.rows[0],status:"unchanged"},reviewed.rows[1]]};
      },
    },
  }, ".qb-paper-list button");
  await act(async () => document.querySelector(".qb-paper-list button").click());
  const upload = document.querySelector(".qb-upload input");
  Object.defineProperty(upload,"files",{value:[new dom.window.File(["source"],"physics.csv")]});
  await act(async () => upload.dispatchEvent(new dom.window.Event("change",{bubbles:true})));
  assert.match(document.body.textContent,/Unknown topic code/);
  await click("Select eligible parts");
  await click("Publish 1 reviewed part");
  assert.deepEqual(publication,{revision:1,fingerprint:"reviewed-fixture",rows:[2]});
  assert.match(document.body.textContent,/Already recorded/);

  const universities = [{ id: 1, name: "Existing university", slug: "existing", country: "India" }];
  const writes = [];
  let failInstitution = true;
  let reads = 0;
  const resources = {
    listUniversities: () => universities,
    listColleges: () => [{ id: 1, name: "College fixture", slug: "college" }],
    listCohorts: () => [{ id: 1, college_id: 1, branch: "CSE", admission_year: 2026 }],
    listSubjects: () => [subject], listPrograms: () => [], listInvitations: () => [],
    listAccessRequests: () => [], listBetaAccessRequests: () => [], listQuestionContributors: () => [],
    listSyllabusVersions: () => [], getAccessPolicy: () => ({ registration_mode: "invite_only" }),
    getSubjectSyllabus: () => subject,
    listAuditEvents: () => ({ items: [], total: 0, limit: 25, offset: 0 }),
    createUniversity: (payload) => {
      writes.push(payload);
      if (failInstitution) throw new Error("Institution fixture offline");
      const value = { id: 2, ...payload }; universities.push(value); return value;
    },
  };
  const adminApi = new Proxy({}, { get: (_, method) => async (...args) => {
    assert.ok(resources[method], `Unexpected admin API call: ${String(method)}`);
    reads++;
    return resources[method](...args);
  } });
  await route("/admin?section=institutions", {
    page: "admin", adminApi, context: { is_platform_admin: true },
  }, '[data-workspace="platform-control-room"]');
  assert.match(document.querySelector(".fresh-admin-main").textContent, /Existing university/);
  const form = [...document.querySelectorAll(".fresh-institution-form")].find((item) => item.elements.country);
  form.elements.name.value = "New university";
  form.elements.slug.value = "new-university";
  const submit = () => form.dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true }));
  await act(async () => submit());
  assert.match(document.body.textContent, /Institution fixture offline/);
  assert.equal(form.elements.name.value, "New university");
  failInstitution = false;
  await act(async () => submit());
  assert.equal(writes.length, 2);
  assert.deepEqual(writes[1], { name: "New university", slug: "new-university", country: "India" });
  assert.equal(form.elements.name.value, "");
  assert.match(document.querySelector(".fresh-admin-main").textContent, /New university/);
  for (const label of ["Access queue", "Institutions", "Curriculum", "Invitations", "User access", "Authors", "Audit & activity"]) {
    const navigation = [...document.querySelectorAll(".fresh-admin-rail button")].find((item) => item.textContent.includes(label));
    assert.ok(navigation, `Section exists: ${label}`);
    await act(async () => navigation.click());
    assert.equal(navigation.getAttribute("aria-current"), "page");
    assert.ok(document.querySelector(".fresh-admin-main h2"), `Section content loaded: ${label}`);
  }
  const priorReads = reads;
  await route("/admin", { page: "admin", adminApi, context: { classes: [] } }, '[data-workspace="student-dashboard"]');
  assert.equal(reads, priorReads, "Direct unauthorized admin URLs never mount the privileged loader");
}
