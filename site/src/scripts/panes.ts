/** Pane focus (the cyan double border) and the labels in a pane's border. */

export function focusPane(pane: Element | null | undefined): void {
  if (!(pane instanceof HTMLElement)) return;
  for (const other of document.querySelectorAll<HTMLElement>("main [data-pane][data-focused]")) {
    if (other !== pane) delete other.dataset.focused;
  }
  pane.dataset.focused = "";
}

/** Rewrite the `─ subtitle` in a pane's title and the label in its bottom border. */
export function setPaneLabels(pane: Element | null, labels: { subtitle?: string | undefined; foot?: string | undefined }): void {
  if (!pane) return;
  const subtitle = pane.querySelector("[data-pane-subtitle]");
  const foot = pane.querySelector("[data-pane-foot]");
  if (subtitle && labels.subtitle !== undefined) subtitle.textContent = `─ ${labels.subtitle}`;
  if (foot && labels.foot !== undefined) foot.textContent = labels.foot;
}

for (const pane of document.querySelectorAll<HTMLElement>("main [data-pane]")) {
  pane.addEventListener("mousedown", () => focusPane(pane));
}
