/** Highlights the menu entry and names the section the reader is in. */
import { sections } from "../data/sections";

const targets = sections.map((s) => document.getElementById(s.id));
const links = sections.map((s) => document.querySelector<HTMLElement>(`[data-menu] a[href="#${s.id}"]`));
const menu = document.querySelector<HTMLElement>("[data-menu]");
const label = document.querySelector("[data-current-section]");
let active = -1;

/**
 * Scroll the menu sideways so the active link shows on narrow screens.
 * Not scrollIntoView: that would also cancel a smooth page scroll in progress.
 */
function reveal(link: HTMLElement): void {
  if (!menu) return;
  const bounds = menu.getBoundingClientRect();
  const box = link.getBoundingClientRect();
  if (box.left < bounds.left) menu.scrollLeft -= bounds.left - box.left;
  else if (box.right > bounds.right) menu.scrollLeft += box.right - bounds.right;
}

/** Index into `sections` of the section the reader is in. */
export const activeSection = (): number => Math.max(active, 0);

function update(): void {
  let next = 0;
  targets.forEach((el, i) => {
    if (el && el.getBoundingClientRect().top <= 120) next = i;
  });
  const atBottom = scrollY > 0 && innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
  if (atBottom) next = sections.length - 1;
  if (next === active) return;
  active = next;
  links.forEach((link, i) => {
    if (i === next) {
      link?.setAttribute("aria-current", "location");
      if (link) reveal(link);
    } else {
      link?.removeAttribute("aria-current");
    }
  });
  if (label) label.textContent = sections[next]?.label ?? "";
}

addEventListener("scroll", update, { passive: true });
update();
