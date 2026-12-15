/**
 * The "Commands ─ veta --help" pane. Write placeholders as `<name>`; the pane
 * dims them. On wide screens the list fills the left column, then the right.
 */
export interface Command {
  readonly usage: string;
  readonly description: string;
}

export const commands: readonly Command[] = [
  { usage: "veta <url>", description: "Extract captions into a normalized transcript.md" },
  { usage: "veta extract <url> --lang es", description: "Same, with a preferred caption language" },
  { usage: "veta extract <url> --force", description: "Re-extract from scratch" },
  { usage: "veta <playlist-url>", description: "Extract every playlist member" },
  { usage: "veta <playlist-url> --only 2,5-8", description: "Extract a subset of members" },
  { usage: "veta doctor", description: "Show which yt-dlp binary will be used" },
  { usage: "veta list", description: "List stored extractions and their status" },
  { usage: "veta purge", description: "Delete all stored extraction data (asks first)" },
  { usage: "veta completion", description: "Print a zsh/bash completion script" },
];
