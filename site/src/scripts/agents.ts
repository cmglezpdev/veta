/** "Paste into" picker: the selected agent goes into the flow line. */
import { selectable } from "./selectable";

const group = document.querySelector<HTMLElement>("[data-agents]");
const name = document.querySelector("[data-agent-name]");

if (group) {
  selectable(group, (item) => {
    if (name) name.textContent = item.dataset.agent ?? "";
  });
}
