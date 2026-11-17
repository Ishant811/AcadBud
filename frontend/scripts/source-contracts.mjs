import { readFileSync } from "node:fs";

const source = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
export const readSyllabusFeature = () => ["features/syllabus/useSyllabusPage.jsx", "features/syllabus/SyllabusPage.jsx", "features/syllabus/FrequencyPanel.jsx", "features/syllabus/CurriculumDetails.jsx", "features/syllabus/SubjectSelectionPanel.jsx", "features/syllabus/TopicWorkspace.jsx"].map(source).join("\n");
export const readQuestionLabFeature = () => ["features/practice/useQuestionLab.jsx", "features/practice/QuestionLabPage.jsx", "features/practice/PracticeSession.jsx", "features/practice/QuestionEntry.jsx"].map(source).join("\n");
export const readStudyFeatures = () => `${readSyllabusFeature()}\n${readQuestionLabFeature()}`;
export const readQuestionBankFeature = () => ["features/question-bank/useQuestionBankManagement.jsx", "features/question-bank/QuestionBankManagement.jsx", "features/question-bank/QuestionPreview.jsx", "features/question-bank/questionBankData.js", "features/question-bank/QuestionEditor.jsx", "features/question-bank/QuestionCatalogue.jsx", "features/question-bank/QuestionQualityPanel.jsx"].map(source).join("\n");
export const readPlatformAdminFeature = () => ["features/admin/usePlatformAdmin.jsx", "features/admin/PlatformAdminPage.jsx", "features/admin/platform/platformAdminData.js", ...["Requests", "Institutions", "Curriculum", "Invitations", "Users", "Contributors", "Audit"].map(name=>`features/admin/platform/${name}Section.jsx`)].map(source).join("\n");
export const readActiveStyles = () => ["styles/workspace-foundation.css", "styles/workspace-design.css", "styles/workspace-features.css", "styles/tokens.css"].map(source).join("\n");
