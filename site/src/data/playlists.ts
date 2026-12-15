import { t, type Definition, type Rich } from "./rich";

export const playlistIntro: Rich = [
  "Pass a playlist URL and every member is extracted. stdout prints the playlist's own ",
  t.code("prompt.md"),
  ". It casts your agent as an orchestrator: one subagent per video, then a ",
  t.code("README.md"),
  " guide that ties the notes together.",
];

/** The "Curate ─ flags" pane. */
export const curateFlags: readonly Definition[] = [
  { term: "--only 2,5-8", detail: ["Just positions 2, 5, 6, 7, 8."] },
  { term: "--skip-only 1,9", detail: ["Everything except positions 1 and 9."] },
  { term: "--skip 5", detail: ["Drop members from the front."] },
  { term: "--limit 10", detail: ["Cap what is left."] },
];

export const curateOrder: Rich = [
  "Order: ",
  t.accent("--only"),
  "/",
  t.accent("--skip-only"),
  " filter by position first, then ",
  t.accent("--skip"),
  ", then ",
  t.accent("--limit"),
  ". So ",
  t.strong("--skip 5 --limit 10"),
  " works like pagination: members 6 to 15.",
];
