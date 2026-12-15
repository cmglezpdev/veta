import { site } from "./site";

/** What search engines and link previews show. `Layout.astro` turns it into `<head>` tags. */
export const meta = {
  title: "veta: YouTube videos to clean Markdown transcripts",
  description:
    "Turn a YouTube URL into a clean Markdown transcript: paragraphs, chapter headings, timestamp links, and a prompt for your AI agent to write notes.",
  siteName: site.name,
  author: "cmglezpdev",
  locale: "en_US",
  /** The page background, `--color-bg` in global.css. */
  themeColor: "#0b1117",
  /** Rendered by `scripts/og.sh` from `og/card.html`. */
  image: {
    path: "/og.png",
    type: "image/png",
    width: 1200,
    height: 630,
    alt: "veta in a terminal pane: a YouTube URL becomes a chaptered Markdown transcript and a prompt for your AI agent.",
  },
} as const;
