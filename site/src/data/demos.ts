import { t, type Definition, type Rich } from "./rich";
import { sampleVideoUrl } from "./site";

/**
 * Terminal sessions as data. `components/Terminal.astro` renders a session
 * statically (the no-JS and reduced-motion state); `scripts/demo-player.ts`
 * replays that same markup line by line. The strings are real `veta` output.
 */
export type DemoLine =
  /** A command typed after the `$` prompt. */
  | { readonly kind: "cmd"; readonly text: string }
  /** A progress step: a cyan braille spinner that resolves to a green check. */
  | { readonly kind: "step"; readonly label: string }
  /** A printed line. Use spans for dimmed or highlighted parts. */
  | { readonly kind: "out"; readonly text: string | Rich }
  /** Animation only: wait before the next line. Renders nothing. */
  | { readonly kind: "pause"; readonly ms: number };

export type DemoId = "first-run" | "re-run" | "playlist";

export interface Demo {
  readonly id: DemoId;
  /** The tab label. */
  readonly title: string;
  readonly lines: readonly DemoLine[];
}

const packageDir = "/Users/you/.veta/ai-replacing-developers-has-officially-failed";

export const playlistDemo: Demo = {
  id: "playlist",
  title: "playlist",
  lines: [
    { kind: "cmd", text: 'veta "https://www.youtube.com/playlist?list=PLb0iCwbNjkuoY7Ix" --only 1-3' },
    { kind: "out", text: "Playlist: Clean Architecture Course — 3/12 member(s)" },
    { kind: "out", text: "[1/3] Intro to Layers" },
    { kind: "step", label: "[1/3] Intro to Layers: Downloading captions (en, manual)" },
    { kind: "out", text: "[1/3] Intro to Layers: done" },
    { kind: "out", text: "[2/3] Dependency Inversion" },
    { kind: "pause", ms: 500 },
    { kind: "out", text: "[2/3] Dependency Inversion: done" },
    { kind: "out", text: "[3/3] Testing Boundaries" },
    { kind: "pause", ms: 500 },
    { kind: "out", text: "[3/3] Testing Boundaries: done" },
    { kind: "out", text: "Playlist finished: 3 extracted, 0 failed, 0 unavailable" },
    { kind: "out", text: "/Users/you/.veta/clean-architecture-course/prompt.md" },
  ],
};

/** The tabs of the demo terminal, in order. The first one plays on scroll. */
export const demos: readonly Demo[] = [
  {
    id: "first-run",
    title: "first run",
    lines: [
      { kind: "cmd", text: `veta "${sampleVideoUrl}"` },
      { kind: "step", label: "Resolving video" },
      { kind: "step", label: "Fetching metadata" },
      {
        kind: "out",
        text: ["  AI Replacing Developers Has Officially Failed", t.dim(" — Sajjaad Khader · 14:48")],
      },
      { kind: "step", label: "Downloading thumbnail" },
      { kind: "step", label: "Downloading captions (en, manual)" },
      { kind: "step", label: "Building transcript" },
      { kind: "step", label: "Generating notes prompt" },
      { kind: "out", text: `${packageDir}/transcript.md` },
      { kind: "out", text: `Prompt ready: ${packageDir}/prompt.md` },
      { kind: "out", text: "Press Enter to copy it to your clipboard (anything else skips)" },
      { kind: "pause", ms: 700 },
      { kind: "out", text: "Copied to clipboard." },
    ],
  },
  {
    id: "re-run",
    title: "re-run",
    lines: [
      { kind: "cmd", text: `veta "${sampleVideoUrl}"` },
      { kind: "step", label: "Resolving video" },
      { kind: "out", text: "Already extracted: ai-replacing-developers-has-officially-failed" },
      { kind: "out", text: `${packageDir}/transcript.md` },
    ],
  },
  playlistDemo,
];

/** The "Streams" pane beside the demo terminal. */
export const streams: readonly Definition[] = [
  {
    term: "stdout",
    detail: ["One line: the path to ", t.code("transcript.md"), ", or to ", t.code("prompt.md"), " for a playlist. Pipe it anywhere."],
  },
  { term: "stderr", detail: ["Spinners, titles and prompts. They never pollute a pipe."] },
  { term: "re-run", detail: ["A finished extraction answers from disk, no network."] },
  { term: "resume", detail: ["An interrupted one picks up at the first unfinished step."] },
  { term: "--force", detail: ["Start from scratch."] },
  { term: "Enter", detail: ["Copies ", t.code("prompt.md"), " to your clipboard. Anything else skips."] },
];
