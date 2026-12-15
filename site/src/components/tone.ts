import type { Tone } from "../data/rich";

/** The color of each tone. The only place content tones become classes. */
export const toneClass: Record<Tone, string> = {
  h1: "text-white font-bold",
  h2: "text-cyan font-bold",
  ts: "text-yellow",
  url: "text-dim",
  em: "text-dim italic",
  dim: "text-dim",
  ok: "text-green",
  warn: "text-yellow",
  accent: "text-cyan",
  code: "text-cyan2",
  strong: "text-white",
  error: "text-red",
};
