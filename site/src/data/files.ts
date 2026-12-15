import { t, type Rich } from "./rich";
import { sampleVideoUrl } from "./site";

/** What the Viewer pane shows for a file: colored text, or the cover art. */
export type FileBody =
  | { readonly kind: "text"; readonly lines: readonly Rich[] }
  | { readonly kind: "cover"; readonly caption: string; readonly note: Rich };

export interface PackageFile {
  readonly id: "transcript" | "prompt" | "cover";
  readonly name: string;
  /** The Viewer pane's footer label. */
  readonly foot: string;
  readonly body: FileBody;
}

/** The sample transcript.md, as veta writes it. */
export const transcriptSample: readonly Rich[] = [
  [t.h1("# AI Replacing Developers Has Officially Failed")],
  [],
  [t.em(`_Sajjaad Khader · 14:48 · ${sampleVideoUrl}_`)],
  [],
  [t.h2("## 1. Why Big Tech's AI Experiment Failed")],
  [],
  [
    t.ts("[`0:00`]"),
    t.url(`(${sampleVideoUrl}&t=0)`),
    " Big tech is in big trouble. For years, they bet that AI would replace …",
  ],
  [],
  [t.h2("## 2. The Software Engineering Market Before AI")],
  [],
  [t.ts("[`1:06`]"), t.url(`(${sampleVideoUrl}&t=66)`), " what's happening with AI in this tech market …"],
];

/** The package folder shown in the Files pane title. */
export const packageFolder = "~/.veta/ai-replacing-…/";

/** The greyed-out last row of the Files tree. */
export const packageRest = "… raw downloads, run record";

export const packageFiles: readonly PackageFile[] = [
  {
    id: "transcript",
    name: "transcript.md",
    foot: "chapters → headings · paragraphs → deep links",
    body: { kind: "text", lines: transcriptSample },
  },
  {
    id: "prompt",
    name: "prompt.md",
    foot: "for Claude Code, Cursor, Codex, ChatGPT",
    // Illustrative excerpt, not the real prompt veta writes. Replace with a real excerpt.
    body: {
      kind: "text",
      lines: [
        [t.dim("<!-- prompt.md · excerpt, illustrative -->")],
        [],
        ["Turn the transcript next to this file into structured study notes."],
        [],
        [t.h2("- Read"), " transcript.md. Its ## headings are the video's chapters."],
        [t.h2("- Write"), " one note per chapter into your working folder."],
        [t.h2("- Cite"), " every claim with the paragraph's timestamp link."],
        [t.h2("- Start"), " README.md with cover.jpg, then link every note."],
      ],
    },
  },
  {
    id: "cover",
    name: "cover.jpg",
    foot: "image",
    body: {
      kind: "cover",
      caption: "cover.jpg",
      note: ["The video's thumbnail. The prompt tells the agent to embed it at the top of the notes README."],
    },
  },
];

/** The "Before" pane: raw YouTube json3 caption events. Illustrative. */
export const rawCaptions: readonly Rich[] = [
  [
    '{"tStartMs":0,"dDurationMs":2160,"segs":[{"utf8":',
    t.error('"big"'),
    '},{"utf8":',
    t.error('" tech"'),
    ',"tOffsetMs":240},{"utf8":',
    t.error('" is"'),
    ',"tOffsetMs":480}]}',
  ],
  ['{"tStartMs":1290,"dDurationMs":870,"aAppend":1,"segs":[{"utf8":"\\n"}]}'],
  [
    '{"tStartMs":2160,"dDurationMs":2400,"segs":[{"utf8":',
    t.error('"in"'),
    '},{"utf8":',
    t.error('" big"'),
    ',"tOffsetMs":120},{"utf8":',
    t.error('" trouble"'),
    ',"tOffsetMs":360}]}',
  ],
];
