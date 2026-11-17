import { animateDismissal } from "./interfaceMotion.js";

let pending = Promise.resolve();

/** Queue explicit, accessible confirmations without browser-native prompts. */
export function confirmAction(
  message,
  { title = "Confirm action", confirmLabel = "Confirm" } = {},
) {
  const show = () =>
    new Promise((resolve) => {
      const previousFocus = document.activeElement;
      const previousOverflow = document.body.style.overflow;
      const dialog = document.createElement("dialog");
      dialog.className = "ab-confirm-dialog";
      dialog.setAttribute("aria-labelledby", "ab-confirm-title");
      dialog.setAttribute("aria-describedby", "ab-confirm-message");
      const heading = document.createElement("h2");
      heading.id = "ab-confirm-title";
      heading.textContent = title;
      const text = document.createElement("p");
      text.id = "ab-confirm-message";
      text.textContent = message;
      const actions = document.createElement("div");
      actions.className = "ab-confirm-actions";
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "fresh-action fresh-action-outline";
      cancel.textContent = "Cancel";
      const confirm = document.createElement("button");
      confirm.type = "button";
      confirm.className = "fresh-action fresh-action-solid";
      confirm.textContent = confirmLabel;
      actions.append(cancel, confirm);
      dialog.append(heading, text, actions);
      let finished = false;
      function finish(result) {
        if (finished) return;
        finished = true;
        cancel.disabled = true;
        confirm.disabled = true;
        animateDismissal(dialog, () => {
          dialog.close();
          dialog.remove();
          document.body.style.overflow = previousOverflow;
          if (previousFocus?.isConnected) previousFocus.focus();
          resolve(result);
        });
      }
      cancel.addEventListener("click", () => finish(false));
      confirm.addEventListener("click", () => finish(true));
      dialog.addEventListener("cancel", (event) => {
        event.preventDefault();
        finish(false);
      });
      dialog.addEventListener("close", () => finish(false));
      dialog.addEventListener("click", (event) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        if (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        )
          finish(false);
      });
      document.body.append(dialog);
      document.body.style.overflow = "hidden";
      dialog.showModal();
      cancel.focus();
    });
  const result = pending.then(show, show);
  pending = result.catch(() => false);
  return result;
}
