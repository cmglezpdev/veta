/** Files tree → Viewer pane. */
import { setPaneLabels } from "./panes";
import { selectable } from "./selectable";

const list = document.querySelector<HTMLElement>("[data-files]");
const viewerPane = document.querySelector("[data-viewer-pane]");

if (list) {
  selectable(list, (tab) => setPaneLabels(viewerPane, { subtitle: tab.dataset.subtitle, foot: tab.dataset.foot }));
}
