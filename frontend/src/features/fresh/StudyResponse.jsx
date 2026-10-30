import { useState } from "react";
import { BookOpenCheck, ChevronDown, Copy, Eye, EyeOff, ListChecks } from "lucide-react";
import MathContent from "@/components/MathContent.jsx";
import { normalizeQuizResult, parseStudyInline, parseStudyMarkdown, studyAnswerKeyToText, studyResultToText } from "./studyResponse.js";

function InlineStudyText({ text }) {
  return parseStudyInline(text).map((token, index) => {
    if (token.type === "code") return <code className="fresh-study-inline-code" key={index}>{token.text}</code>;
    if (token.type === "strong") return <strong key={index}><MathContent>{token.text}</MathContent></strong>;
    if (token.type === "emphasis") return <em key={index}><MathContent>{token.text}</MathContent></em>;
    return <MathContent key={index}>{token.text}</MathContent>;
  });
}

function MarkdownStudyOutput({ value }) {
  const blocks = parseStudyMarkdown(value);
  return <div className="fresh-study-response" aria-label="Formatted study response">
    {blocks.map((block, index) => {
      if (block.type === "heading") {
        const Heading = `h${block.level + 2}`;
        return <Heading key={index}><InlineStudyText text={block.text} /></Heading>;
      }
      if (block.type === "unordered-list" || block.type === "ordered-list") {
        const List = block.type === "ordered-list" ? "ol" : "ul";
        return <List key={index}>{block.items.map((item, itemIndex) => <li key={itemIndex}><InlineStudyText text={item} /></li>)}</List>;
      }
      if (block.type === "code") return <pre className="fresh-study-code" key={index}><code>{block.text}</code></pre>;
      if (block.type === "math") return <div className="fresh-study-display-math" key={index}><MathContent as="div">{block.text}</MathContent></div>;
      if (block.type === "quote") return <blockquote key={index}>{block.text.split("\n").map((line, lineIndex) => <p key={lineIndex}><InlineStudyText text={line} /></p>)}</blockquote>;
      if (block.type === "divider") return <hr key={index} />;
      return <p key={index}><InlineStudyText text={block.text} /></p>;
    })}
  </div>;
}

function quizPrompt(item) {
  if (typeof item === "string") return item;
  return item?.question ?? item?.question_text ?? item?.prompt ?? item?.text ?? "Question text unavailable.";
}
function quizOptions(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) return [];
  return Array.isArray(item.options) ? item.options : Array.isArray(item.choices) ? item.choices : [];
}
function optionText(option) {
  if (typeof option === "string") return option;
  return option?.text ?? option?.label ?? option?.value ?? option?.key ?? option?.name ?? "Option";
}

function QuizOutput({ result }) {
  const quiz = normalizeQuizResult(result);
  const [showAnswers, setShowAnswers] = useState(false);
  const [responses, setResponses] = useState({});
  if (!quiz) return <div className="fresh-study-quiz-empty" role="status"><p>AcadBud could not interpret this as a structured quiz, so it has not displayed a raw response that might mix questions with the answer key.</p><p>Try generating the quiz again or switch to Explain to review the material.</p></div>;

  const renderAnswerKey = (answerKey) => {
    if (Array.isArray(answerKey)) {
      return <ol>{answerKey.map((answer, index) => <li key={index}><InlineStudyText text={typeof answer === "string" ? answer : studyResultToText(answer)} /></li>)}</ol>;
    }
    if (answerKey && typeof answerKey === "object") {
      return <dl className="fresh-study-answer-key">{Object.entries(answerKey).map(([question, answer]) => <div key={question}><dt>{question}</dt><dd><InlineStudyText text={typeof answer === "string" ? answer : studyResultToText(answer)} /></dd></div>)}</dl>;
    }
    return <MarkdownStudyOutput value={String(answerKey ?? "No answer key was returned.")} />;
  };

  return <div className="fresh-study-quiz" aria-label="Generated revision quiz">
    <div className="fresh-study-quiz-intro"><span><ListChecks size={18} /></span><div><b>Revision quiz</b><p>Try each question before opening the separate answer key.</p></div><strong>{quiz.questions.length} question{quiz.questions.length === 1 ? "" : "s"}</strong></div>
    {quiz.questions.length ? <ol className="fresh-study-quiz-list">{quiz.questions.map((item, index) => {
      const question = String(quizPrompt(item));
      const options = quizOptions(item);
      const name = `study-quiz-${index}`;
      return <li className="fresh-study-quiz-question" key={index}><div className="fresh-study-quiz-number">{String(index + 1).padStart(2, "0")}</div><div className="fresh-study-quiz-question-body"><MathContent as="div">{question}</MathContent>{options.length > 0 ? <fieldset className="fresh-study-quiz-options"><legend className="fresh-sr-only">Answers for question {index + 1}</legend>{options.map((option, optionIndex) => { const value = String(optionIndex); return <label key={optionIndex} className={responses[index] === value ? "selected" : ""}><input type="radio" name={name} value={value} checked={responses[index] === value} onChange={() => setResponses((previous) => ({ ...previous, [index]: value }))} /><span className="fresh-study-quiz-option-letter">{String.fromCharCode(65 + optionIndex)}</span><span><MathContent>{String(optionText(option))}</MathContent></span></label>; })}</fieldset> : <label className="fresh-study-short-answer"><span>Your attempt</span><textarea rows={2} value={responses[index] || ""} onChange={(event) => setResponses((previous) => ({ ...previous, [index]: event.target.value }))} placeholder="Write your answer before revealing the key…" /></label>}</div></li>;
    })}</ol> : <div className="fresh-study-quiz-empty"><p>The provider returned an answer key but no usable question list. The key remains separate below.</p></div>}
    {quiz.answerKey != null && <section className="fresh-study-answer-section"><button type="button" className="fresh-study-answer-toggle" onClick={() => setShowAnswers((value) => !value)} aria-expanded={showAnswers}>{showAnswers ? <EyeOff size={15} /> : <Eye size={15} />}{showAnswers ? "Hide answer key" : "Reveal answer key"}<ChevronDown size={15} /></button>{showAnswers && <div className="fresh-study-answer-content"><div className="fresh-study-answer-heading"><h3><BookOpenCheck size={16} /> Answer key</h3><button type="button" onClick={() => navigator.clipboard?.writeText(studyAnswerKeyToText(quiz.answerKey))}><Copy size={14} /> Copy key</button></div>{renderAnswerKey(quiz.answerKey)}</div>}</section>}
  </div>;
}

export default function StudyResponse({ task, result }) {
  if (task === "make_quiz") return <QuizOutput result={result} />;
  if (typeof result === "string") return <MarkdownStudyOutput value={result} />;
  return <MarkdownStudyOutput value={studyResultToText(result)} />;
}
