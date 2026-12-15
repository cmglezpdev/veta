/** Videos list → Preview pane. */
import { focusPane, setPaneLabels } from "./panes";
import { selectable, type Selectable } from "./selectable";

const list = document.querySelector<HTMLElement>("[data-videos]");
const listPane = list?.closest("[data-pane]") ?? null;
const previewPane = document.querySelector("[data-preview-pane]");

export const videos: Selectable | undefined = list
  ? selectable(list, (tab, i, items) => {
      setPaneLabels(previewPane, { subtitle: tab.dataset.subtitle, foot: tab.dataset.foot });
      setPaneLabels(listPane, { foot: `${i + 1} of ${items.length}` });
      focusPane(listPane);
    })
  : undefined;
