import { t, type Rich } from "./rich";
import { site } from "./site";

/** The hero pane. */
export const hero = {
  tagline: "// extract the valuable core of a video into clean notes",
  lead: "Turn a YouTube URL into a clean, chaptered Markdown transcript, ready for you or an AI agent to turn into real notes.",
  facts: ["free", "open source", site.license, `Node ${site.nodeVersion}+`, "needs yt-dlp"],
} as const;

export interface Step {
  readonly n: string;
  readonly name: string;
  readonly detail: Rich;
}

/** The "how it works" pane. */
export const howItWorks: { readonly intro: Rich; readonly steps: readonly Step[]; readonly outro: Rich } = {
  intro: [
    "YouTube gives you subtitles: thousands of two-second fragments stuffed with timing metadata. veta turns that noise into something you can read.",
  ],
  steps: [
    { n: "01", name: "extract", detail: ["captions, metadata and cover.jpg through yt-dlp"] },
    {
      n: "02",
      name: "normalize",
      detail: [
        "fragments become paragraphs, chapters become ",
        t.accent("##"),
        " headings, every paragraph links to its exact second",
      ],
    },
    {
      n: "03",
      name: "hand off",
      detail: ["writes ", t.code("prompt.md"), " for your AI agent. veta never writes the notes itself."],
    },
  ],
  outro: [
    "Safe to re-run: finished work answers from disk, interrupted work resumes. stdout is one line, so it pipes.",
  ],
};
