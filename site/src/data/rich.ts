/**
 * Colored text, the way a terminal prints it. A `Rich` value is one line:
 * plain strings and toned spans, in order. Multi-line blocks are
 * `readonly Rich[]`, one entry per line (an empty array is a blank line).
 *
 * Components map each tone to a color in one table (`components/Rich.astro`),
 * so content never names a CSS class.
 */
export type Tone =
  | "h1" // markdown `#` heading: white, bold
  | "h2" // markdown `##` heading, list markers: cyan, bold
  | "ts" // timestamp link text: yellow
  | "url" // link target: dim
  | "em" // italic metadata line: dim italic
  | "dim"
  | "ok" // green
  | "warn" // yellow
  | "accent" // cyan: flags, folders
  | "code" // light cyan: file names, paths, commands
  | "strong" // white
  | "error"; // red

/**
 * Spans `scripts/version.ts` updates from npm after load: `version` text is
 * replaced, `beta` text is hidden once the CLI reaches 1.0.
 */
export type Live = "version" | "beta";

export interface Span {
  readonly text: string;
  readonly tone?: Tone;
  readonly live?: Live;
}

export type Rich = readonly (string | Span)[];

const tone =
  (t: Tone) =>
  (text: string): Span => ({ text, tone: t });

/** Span helpers: `["writes ", t.code("prompt.md"), " for your agent"]`. */
export const t = {
  h1: tone("h1"),
  h2: tone("h2"),
  ts: tone("ts"),
  url: tone("url"),
  em: tone("em"),
  dim: tone("dim"),
  ok: tone("ok"),
  warn: tone("warn"),
  accent: tone("accent"),
  code: tone("code"),
  strong: tone("strong"),
  error: tone("error"),
} as const satisfies Record<Tone, (text: string) => Span>;

/** A span the page keeps current: `live("version", build.version)`. */
export const live = (kind: Live, text: string, tone?: Tone): Span => ({ text, live: kind, ...(tone && { tone }) });

/** A key/value row, as in the "Streams", "Curate" and "Requirements" panes. */
export interface Definition {
  readonly term: string;
  readonly detail: Rich;
}
