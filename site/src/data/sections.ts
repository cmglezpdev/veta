/**
 * The section registry. The menu bar, the `[n] label` section headers, the
 * scroll-spy and the number-key bindings all read this list, so adding,
 * renaming or reordering a section happens here and nowhere else.
 */
export type SectionKey = "1" | "2" | "3" | "4" | "5" | "6";

export interface Section {
  readonly key: SectionKey;
  /** The element id and `#hash` of the section. */
  readonly id: string;
  readonly label: string;
}

export const sections = [
  { key: "1", id: "about", label: "about" },
  { key: "2", id: "demo", label: "demo" },
  { key: "3", id: "output", label: "output" },
  { key: "4", id: "agents", label: "agents" },
  { key: "5", id: "playlists", label: "playlists" },
  { key: "6", id: "install", label: "install" },
] as const satisfies readonly Section[];

export type SectionId = (typeof sections)[number]["id"];

export function section(id: SectionId): Section {
  const found = sections.find((s) => s.id === id);
  if (!found) throw new Error(`unknown section: ${id}`);
  return found;
}

export const isSectionKey = (key: string): key is SectionKey =>
  sections.some((s) => s.key === key);
