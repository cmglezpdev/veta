import { sections } from "./sections";

/**
 * Every keyboard binding, in one table. `scripts/keys.ts` dispatches a keydown
 * through it, the status bar renders the entries that set `bar`, and the help
 * dialog renders the entries that set `help`, all in table order.
 */
export type KeyAction =
  | "jump"
  | "copy-install"
  | "help"
  | "close-help"
  | "top"
  | "replay"
  | "next"
  | "prev";

export interface KeyBinding {
  /** How the key is written in the status bar. */
  readonly key: string;
  /** `KeyboardEvent.key` values that trigger the action. */
  readonly keys: readonly string[];
  readonly action: KeyAction;
  /** What the key does, as the status bar says it. */
  readonly label: string;
  /** Where the status bar shows it. Omitted: not in the status bar. */
  readonly bar?: "always" | "desktop";
  /** A shorter label for narrow screens. */
  readonly mobileLabel?: string;
  /** Its row in the help dialog. Omitted: covered by another row. */
  readonly help?: { readonly key: string; readonly text: string };
}

export const keymap = [
  {
    key: sections.length > 1 ? `1-${sections.length}` : "1",
    keys: sections.map((s) => s.key),
    action: "jump",
    label: "jump",
    bar: "desktop",
    help: {
      key: `1 … ${sections.length}`,
      text: `jump to ${sections.map((s) => s.label).join(", ")}`,
    },
  },
  {
    key: "c",
    keys: ["c"],
    action: "copy-install",
    label: "copy install",
    mobileLabel: "copy",
    bar: "always",
    help: { key: "c", text: "copy the install command" },
  },
  {
    key: "?",
    keys: ["?"],
    action: "help",
    label: "help",
    bar: "always",
    help: { key: "?  esc", text: "toggle this help" },
  },
  {
    key: "q",
    keys: ["q"],
    action: "top",
    label: "top",
    bar: "always",
    help: { key: "q", text: "back to top" },
  },
  {
    key: "j",
    keys: ["j"],
    action: "next",
    label: "next video",
    help: { key: "j / k", text: "move the selection in Videos" },
  },
  { key: "k", keys: ["k"], action: "prev", label: "previous video" },
  {
    key: "r",
    keys: ["r"],
    action: "replay",
    label: "replay",
    help: { key: "r", text: "replay the terminal demo" },
  },
  { key: "esc", keys: ["Escape"], action: "close-help", label: "close help" },
] as const satisfies readonly KeyBinding[];

export function bindingFor(key: string): KeyBinding | undefined {
  return (keymap as readonly KeyBinding[]).find((b) => b.keys.includes(key));
}
