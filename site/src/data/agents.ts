import type { DemoLine } from "./demos";
import { t, type Rich } from "./rich";

/** The "Paste into" picker. The first one starts selected. */
export const agents: readonly string[] = ["Claude Code", "Cursor", "Codex", "ChatGPT", "any agent"];

export const handoffIntro: Rich = [
  "veta does not write notes. It extracts, normalizes, and hands off. Next to the transcript it writes a prompt that tells an agent how to turn it into timestamp-cited study notes.",
];

/** The tail of a run, where veta offers to copy the prompt. */
export const handoffLines: readonly DemoLine[] = [
  { kind: "out", text: [t.dim("…")] },
  { kind: "out", text: ["Prompt ready: ", t.code("~/.veta/ai-replacing-…/prompt.md")] },
  { kind: "out", text: "Press Enter to copy it to your clipboard (anything else skips)" },
  { kind: "out", text: [t.dim("⏎")] },
  { kind: "out", text: "Copied to clipboard." },
];

/** The flow line under the picker; the selected agent goes between the halves. */
export const flow = { before: ["prompt.md", "clipboard"], after: ["notes in its working folder"] } as const;

/** Example of what the agent writes. Illustrative file names. */
export const notesTree: readonly Rich[] = [
  [t.accent("my-vault/ai-replacing-developers/")],
  [t.dim("├──"), " README.md          ", t.dim("← cover + index")],
  [t.dim("├──"), " 01-why-big-tech-ai-failed.md"],
  [t.dim("├──"), " 02-market-before-ai.md"],
  [t.dim("└──"), " 03-what-comes-next.md"],
];

export const notesNote: Rich = [
  "The agent writes into its own working folder: an Obsidian vault, a project folder. The prompt asks it to embed ",
  t.code("cover.jpg"),
  " at the top of the README and cite every claim with a timestamp link.",
];
