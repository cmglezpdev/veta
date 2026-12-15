/**
 * Single selection over a `role="tablist"` or `role="radiogroup"` element whose
 * markup already marks the selected item. Keeps aria-selected / aria-checked,
 * the roving tabindex and each tab's `aria-controls` panel in sync, and adds
 * arrow-key, Home and End navigation.
 */
export interface Selectable {
  readonly index: number;
  readonly items: readonly HTMLElement[];
  select(index: number, options?: { focus?: boolean }): void;
  /** Move the selection by `delta`, wrapping around. */
  step(delta: number): void;
}

export function selectable(
  list: HTMLElement,
  onSelect?: (item: HTMLElement, index: number, items: readonly HTMLElement[]) => void,
): Selectable {
  const role = list.getAttribute("role") === "radiogroup" ? "radio" : "tab";
  const state = role === "radio" ? "aria-checked" : "aria-selected";
  const items = [...list.querySelectorAll<HTMLElement>(`[role="${role}"]`)];
  let index = Math.max(0, items.findIndex((item) => item.getAttribute(state) === "true"));

  function select(next: number, { focus = false } = {}): void {
    const count = items.length;
    if (count === 0) return;
    index = ((next % count) + count) % count;
    items.forEach((item, i) => {
      const on = i === index;
      item.setAttribute(state, String(on));
      item.tabIndex = on ? 0 : -1;
      const panelId = item.getAttribute("aria-controls");
      const panel = panelId ? document.getElementById(panelId) : null;
      if (panel) panel.hidden = !on;
    });
    const item = items[index]!;
    if (focus) item.focus();
    onSelect?.(item, index, items);
  }

  const vertical = role === "radio" || list.getAttribute("aria-orientation") === "vertical";
  const moves: Record<string, () => number> = {
    [vertical ? "ArrowDown" : "ArrowRight"]: () => index + 1,
    [vertical ? "ArrowUp" : "ArrowLeft"]: () => index - 1,
    Home: () => 0,
    End: () => items.length - 1,
  };

  list.addEventListener("click", (event) => {
    const item = (event.target as Element).closest<HTMLElement>(`[role="${role}"]`);
    if (item && items.includes(item)) select(items.indexOf(item));
  });
  list.addEventListener("keydown", (event) => {
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    select(move(), { focus: true });
  });

  return {
    get index() {
      return index;
    },
    items,
    select,
    step: (delta) => select(index + delta),
  };
}
