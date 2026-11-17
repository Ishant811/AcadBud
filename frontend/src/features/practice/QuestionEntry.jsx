import { Action, Eyebrow, Tag } from "@/components/workspace/WorkspacePageUI.jsx";

import { Bookmark, ChevronDown } from "lucide-react";
import { API } from "@/lib/config.js";
import MathContent from "@/components/MathContent.jsx";

export default function QuestionEntry({
  item,
  index,
  saved,
  toggleSavedQuestion,
  busyBookmarks,
  toggleAnswer,
  busyAnswers,
  answer,
  answerErrors,
}) {
return <article className="fresh-question-entry fresh-question-entry-interaction" key={item.id}><div className="fresh-question-entry-index">{String(index + 1).padStart(2, "0")}<span>Q{item.question_no || index + 1}</span></div><div className="fresh-question-entry-main"><div className="fresh-question-meta-line"><Tag>{item.exam_year || "Year n/a"}</Tag><span>{String(item.exam_type || "Paper").replaceAll("-", " ")}</span>{item.paper_code && <span>{item.paper_code}</span>}<span>{item.marks ?? "—"} marks</span></div><MathContent as="div" className="fresh-question-text">{item.question_text || "Question text unavailable."}</MathContent>{item.options?.length > 0 && <ol className="fresh-choice-list" type="A">{item.options.map((option, index) => <li key={option.key || index}><b>{option.key || String.fromCharCode(65 + index)}.</b> <MathContent>{option.text ?? String(option)}</MathContent></li>)}</ol>}{item.matrix_data?.length > 0 && <div className="fresh-matrix-table"><table><tbody>{item.matrix_data.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}><MathContent>{String(cell ?? "")}</MathContent></td>)}</tr>)}</tbody></table></div>}{item.image_url && <img className="fresh-question-diagram" src={String(item.image_url).startsWith("http") ? item.image_url : `${API}${item.image_url}`} alt="Question diagram" />}<div className="fresh-question-entry-actions"><Action variant={saved ? "sage" : "outline"} onClick={() => toggleSavedQuestion(item)} disabled={Boolean(busyBookmarks[String(item.id)])} ariaLabel={busyBookmarks[String(item.id)] ? "Updating revision queue" : saved ? "Remove question from revision queue" : "Save question for revision"}><Bookmark size={15} fill={saved ? "currentColor" : "none"} /> {busyBookmarks[String(item.id)] ? (saved ? "Removing…" : "Saving…") : saved ? "Saved for revision" : "Save for revision"}</Action><Action variant="quiet" onClick={() => toggleAnswer(item)} disabled={Boolean(busyAnswers[String(item.id)])} ariaExpanded={Boolean(answer)} ariaControls={`fresh-answer-${item.id}`}>{busyAnswers[String(item.id)] ? "Loading verified answer…" : answer ? "Hide answer" : "Reveal verified answer"}<ChevronDown size={15} /></Action></div>{answerErrors[String(item.id)] && <p className="fresh-inline-error" role="alert">{answerErrors[String(item.id)]}</p>}{answer && <section className="fresh-answer-reveal" id={`fresh-answer-${item.id}`}><Eyebrow>ANSWER KEY / SERVER RESPONSE</Eyebrow>{answer.answer_text ? <div><b>Verified answer</b><MathContent as="div">{answer.answer_text}</MathContent></div> : null}{answer.correct_option_keys?.length > 0 && <p><b>Correct option{answer.correct_option_keys.length > 1 ? "s" : ""}:</b> {answer.correct_option_keys.join(", ")}</p>}{answer.solution_text ? <div><b>Verified solution</b><MathContent as="div">{answer.solution_text}</MathContent></div> : null}{!answer.answer_verified && !answer.solution_verified && <p>No verified answer or solution is available yet.</p>}</section>}</div></article>;
}
