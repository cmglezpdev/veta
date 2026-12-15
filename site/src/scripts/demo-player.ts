/**
 * Replays a demo terminal. The terminal's static markup (Terminal.astro) is
 * the final state; the player hides its lines and reveals them one by one,
 * typing commands and spinning steps. With reduced motion it leaves the
 * static markup alone.
 */
import { reducedMotion } from "./motion";
import { selectable } from "./selectable";

const SPINNER = "⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏";
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const section = document.getElementById("demo");
const tabList = document.querySelector<HTMLElement>("[data-demo-tabs]");
let run = 0;
let started = false;

const linesOf = (panel: HTMLElement) => [...panel.querySelectorAll<HTMLElement>("[data-line]")];

/** Put every line back in its final, static state. Safe to call mid-animation. */
function reset(panel: HTMLElement): void {
  panel.querySelectorAll("[data-caret]").forEach((caret) => caret.remove());
  for (const cmd of panel.querySelectorAll<HTMLElement>("[data-cmd]")) cmd.textContent = cmd.dataset.cmd ?? "";
  for (const glyph of panel.querySelectorAll<HTMLElement>("[data-glyph]")) {
    glyph.textContent = glyph.dataset.glyph ?? "";
    delete glyph.dataset.spinning;
  }
  for (const line of linesOf(panel)) line.hidden = line.dataset.line === "pause";
}

async function typeCommand(line: HTMLElement, cursor: Element | null, live: () => boolean): Promise<void> {
  const cmd = line.querySelector<HTMLElement>("[data-cmd]");
  if (!cmd) return;
  const text = cmd.dataset.cmd ?? "";
  const caret = cursor?.cloneNode(true);
  if (caret instanceof HTMLElement) {
    caret.removeAttribute("data-cursor");
    caret.dataset.caret = "";
    line.append(caret);
  }
  for (let i = 1; i <= text.length && live(); i++) {
    cmd.textContent = text.slice(0, i);
    await sleep(i < 6 ? 70 : 18);
  }
  if (live()) await sleep(350);
  if (caret instanceof Element) caret.remove();
}

async function spin(line: HTMLElement, live: () => boolean): Promise<void> {
  const glyph = line.querySelector<HTMLElement>("[data-glyph]");
  if (!glyph) return;
  glyph.dataset.spinning = "";
  const frames = 7 + Math.floor(Math.random() * 9);
  for (let i = 0; i < frames; i++) {
    if (!live()) return;
    glyph.textContent = SPINNER[i % SPINNER.length] ?? "";
    await sleep(80);
  }
  glyph.textContent = glyph.dataset.glyph ?? "";
  delete glyph.dataset.spinning;
}

async function play(panel: HTMLElement): Promise<void> {
  started = true;
  const id = ++run;
  const live = () => id === run;
  reset(panel);
  if (reducedMotion) return;
  const lines = linesOf(panel);
  for (const line of lines) line.hidden = true;
  const cursor = panel.querySelector("[data-cursor]");
  for (const line of lines) {
    if (!live()) return;
    if (line.dataset.line === "pause") {
      await sleep(Number(line.dataset.ms));
      continue;
    }
    line.hidden = false;
    panel.scrollTop = panel.scrollHeight;
    if (line.dataset.line === "cmd") await typeCommand(line, cursor, live);
    else if (line.dataset.line === "step") await spin(line, live);
    else if (line.dataset.line === "out") await sleep(180);
  }
}

const panelOf = (tab: HTMLElement | undefined) => {
  const id = tab?.getAttribute("aria-controls");
  return id ? document.getElementById(id) : null;
};

const tabs = tabList ? selectable(tabList, (tab) => {
  const panel = panelOf(tab);
  if (panel) void play(panel);
}) : undefined;

/** Replay the selected session from the start. */
export function replay(): void {
  const panel = panelOf(tabs?.items[tabs.index]);
  if (panel) void play(panel);
}

document.querySelector("[data-replay]")?.addEventListener("click", replay);

// Start the first session when the demo scrolls into view, from an empty terminal.
const first = panelOf(tabs?.items[tabs.index]);
if (section && first && !reducedMotion) {
  for (const line of linesOf(first)) line.hidden = true;
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      observer.disconnect();
      if (!started) replay();
    },
    { threshold: 0.3 },
  );
  observer.observe(section);
}
