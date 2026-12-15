/**
 * Copy buttons (`data-copy="text"`) and the `c` shortcut. The button shows
 * `✓ copied` for a moment; the status bar's live region says what was copied.
 */
const flashRegion = document.querySelector("[data-flash]");
const hints = document.querySelector<HTMLElement>("[data-hints]");
const labels = new WeakMap<HTMLElement, string>();
const timers = new WeakMap<HTMLElement, number>();
let flashTimer: number | undefined;

function flash(message: string): void {
  if (!flashRegion || !hints) return;
  flashRegion.textContent = message;
  hints.hidden = true;
  clearTimeout(flashTimer);
  flashTimer = window.setTimeout(() => {
    flashRegion.textContent = "";
    hints.hidden = false;
  }, 1800);
}

async function copy(button: HTMLElement): Promise<void> {
  const text = button.dataset.copy ?? "";
  let ok = true;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    ok = false;
  }
  if (!labels.has(button)) labels.set(button, button.innerHTML);
  button.textContent = ok ? "✓ copied" : "✗ failed";
  button.dataset.state = ok ? "ok" : "failed";
  clearTimeout(timers.get(button));
  timers.set(
    button,
    window.setTimeout(() => {
      button.innerHTML = labels.get(button) ?? "copy";
      delete button.dataset.state;
    }, 1600),
  );
  flash(ok ? `✓ copied: ${text}` : "✗ clipboard blocked");
}

/** The `c` key: copy through the hero's button, so it shows the feedback. */
export function copyInstall(): void {
  const button = document.querySelector<HTMLElement>("[data-copy-shortcut]");
  if (button) void copy(button);
}

document.addEventListener("click", (event) => {
  const button = (event.target as Element).closest<HTMLElement>("[data-copy]");
  if (button) void copy(button);
});
