/**
 * The global keyboard handler and the status-bar hint buttons. Both dispatch
 * through `data/keymap.ts`; `actions` must handle every KeyAction.
 */
import { bindingFor, type KeyAction } from "../data/keymap";
import { isSectionKey, sections } from "../data/sections";
import { copyInstall } from "./copy";
import { replay } from "./demo-player";
import { scrollBehavior } from "./motion";
import { focusPane } from "./panes";
import { activeSection } from "./scroll-spy";
import { videos } from "./videos";

const help = document.querySelector<HTMLDialogElement>("[data-help]");

/** Number keys jump to that section; the status-bar button goes to the next one. */
function jump(key: string): void {
  const target = isSectionKey(key)
    ? sections.find((s) => s.key === key)
    : sections[(activeSection() + 1) % sections.length];
  const el = target && document.getElementById(target.id);
  if (!el) return;
  el.scrollIntoView({ behavior: scrollBehavior });
  focusPane(el.querySelector("[data-pane]"));
}

function toggleHelp(): void {
  if (!help) return;
  if (help.open) help.close();
  else help.showModal();
}

const actions: Record<KeyAction, (key: string) => void> = {
  jump,
  "copy-install": copyInstall,
  help: toggleHelp,
  "close-help": () => help?.close(),
  top: () => scrollTo({ top: 0, behavior: scrollBehavior }),
  replay,
  next: () => videos?.step(1),
  prev: () => videos?.step(-1),
};

const isKeyAction = (value: string | undefined): value is KeyAction => value !== undefined && value in actions;

/** Keys belong to the field while the reader types in one. */
function isTyping(el: Element | null): boolean {
  return (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement ||
    (el instanceof HTMLElement && el.isContentEditable)
  );
}

addEventListener("keydown", (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
  if (isTyping(document.activeElement)) return;
  const binding = bindingFor(event.key);
  if (!binding) return;
  // While help is open, only the keys that close it work.
  if (help?.open && binding.action !== "help" && binding.action !== "close-help") return;
  event.preventDefault();
  actions[binding.action](event.key);
});

document.querySelector("[data-hints]")?.addEventListener("click", (event) => {
  const action = (event.target as Element).closest<HTMLElement>("[data-action]")?.dataset.action;
  if (isKeyAction(action)) actions[action]("");
});

// A click on the dimmed backdrop (the dialog element itself) closes help.
help?.addEventListener("click", (event) => {
  if (event.target === help) help.close();
});
