import { useRef } from "react";
import { API } from "@/lib/config.js";

export default function QuestionFigure({ item }) {
  const dialog = useRef(null);
  if (!item.image_url) return null;
  const url = item.image_url.startsWith("http")
    ? item.image_url
    : API + item.image_url;
  const description =
    item.image_description || "Diagram for question " + item.question_no;
  return (
    <>
      <button
        type="button"
        className="qb-figure-button"
        aria-label={"Enlarge " + description}
        onClick={() => dialog.current?.showModal()}
      >
        <img className="fresh-question-diagram" src={url} alt={description} />
      </button>
      <dialog ref={dialog} className="qb-figure" aria-label={description}>
        <button type="button" autoFocus onClick={() => dialog.current.close()}>
          Close diagram
        </button>
        <img src={url} alt={description} />
      </dialog>
    </>
  );
}
