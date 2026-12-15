import { transcriptSample } from "./files";
import { t, type Rich } from "./rich";

/**
 * The "Videos ─ veta list" pane and its Preview pane. Status strings follow
 * `src/cli/list.ts` in the CLI.
 */
export type VideoStatus =
  | { readonly kind: "complete" }
  | { readonly kind: "incomplete"; readonly step: string }
  | { readonly kind: "playlist"; readonly extracted: number; readonly total: number };

export interface Preview {
  /** The file name in the Preview pane title. */
  readonly file: string;
  /** The Preview pane's footer label. */
  readonly foot: string;
  readonly lines: readonly Rich[];
}

export interface Video {
  /** The package folder name under ~/.veta. */
  readonly name: string;
  /** `veta list`'s updated column, MM-DD HH:mm. */
  readonly updated: string;
  readonly status: VideoStatus;
  readonly preview: Preview;
  /** Playlist members, listed nested under the playlist. */
  readonly members?: readonly Video[];
}

const member = (title: string, position: number): Rich[] => [
  [t.h1(`# ${title}`)],
  [],
  [t.em(`_Clean Architecture Course · member ${position}/12_`)],
  [],
  ["A playlist member gets its own package, like any"],
  ["single video: transcript.md, prompt.md, cover.jpg."],
  [],
  [t.dim("veta list nests it under its playlist and never")],
  [t.dim("shows it twice.")],
];

// Sample data: the dates are invented, and so is the whole
// rust-ownership-in-ten-minutes row. Replace with a real `veta list`.
export const videos: readonly Video[] = [
  {
    name: "ai-replacing-developers-has-officially-failed",
    updated: "12-12 18:04",
    status: { kind: "complete" },
    preview: { file: "transcript.md", foot: "markdown", lines: transcriptSample },
  },
  {
    name: "rust-ownership-in-ten-minutes",
    updated: "12-11 09:41",
    status: { kind: "incomplete", step: "captions_downloaded" },
    preview: {
      file: "run record",
      foot: "resumable",
      lines: [
        [t.h1("# rust-ownership-in-ten-minutes")],
        [],
        [t.em("run record · interrupted")],
        [],
        ["  ", t.ok("✓"), " metadata_fetched"],
        ["  ", t.ok("✓"), " thumbnail_downloaded"],
        ["  ", t.warn("·"), " captions_downloaded   ", t.warn("← stopped here")],
        ["  ", t.dim("·"), " transcript_normalized"],
        ["  ", t.dim("·"), " prompt_generated"],
        [],
        ["Run the same command again and veta resumes"],
        ["at ", t.warn("captions_downloaded"), ". Add ", t.accent("--force"), " to start over."],
      ],
    },
  },
  {
    name: "clean-architecture-course",
    updated: "12-10 21:15",
    status: { kind: "playlist", extracted: 3, total: 12 },
    preview: {
      file: "prompt.md",
      foot: "playlist",
      lines: [
        [t.dim("~/.veta/clean-architecture-course/")],
        [t.dim("├──"), " prompt.md     ", t.dim("← printed on stdout")],
        [t.dim("└──"), " 3 member packages"],
        [],
        [t.h1("# Clean Architecture Course"), "   ", t.dim("(prompt.md, excerpt)")],
        [],
        ["You are the orchestrator for 3 videos."],
        [t.h2("1."), " Start one subagent per video. Each turns its"],
        ["   transcript.md into timestamp-cited notes."],
        [t.h2("2."), " When all finish, write README.md: a guide"],
        ["   that ties the notes together."],
      ],
    },
    members: [
      {
        name: "intro-to-layers",
        updated: "12-10 21:13",
        status: { kind: "complete" },
        preview: { file: "transcript.md", foot: "member 1", lines: member("Intro to Layers", 1) },
      },
      {
        name: "dependency-inversion",
        updated: "12-10 21:14",
        status: { kind: "complete" },
        preview: { file: "transcript.md", foot: "member 2", lines: member("Dependency Inversion", 2) },
      },
      {
        name: "testing-boundaries",
        updated: "12-10 21:15",
        status: { kind: "complete" },
        preview: { file: "transcript.md", foot: "member 3", lines: member("Testing Boundaries", 3) },
      },
    ],
  },
];

/** One row of the list: a top-level video, or a member nested under one. */
export interface VideoRow {
  readonly video: Video;
  readonly nested: boolean;
}

/** The list in display order, members right under their playlist. */
export const videoRows: readonly VideoRow[] = videos.flatMap((video) => [
  { video, nested: false },
  ...(video.members ?? []).map((m) => ({ video: m, nested: true })),
]);

/** The glyph, tone and text `veta list` shows for a status. */
export function describeStatus(status: VideoStatus): { glyph: string; tone: "ok" | "warn" | "accent"; text: string } {
  switch (status.kind) {
    case "complete":
      return { glyph: "✓", tone: "ok", text: "complete" };
    case "incomplete":
      return { glyph: "◐", tone: "warn", text: `incomplete: ${status.step}` };
    case "playlist":
      return { glyph: "▤", tone: "accent", text: `playlist: ${status.extracted}/${status.total} extracted` };
  }
}
