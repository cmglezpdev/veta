/** Whether the visitor asked for reduced motion. Read once, at load. */
export const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const scrollBehavior: ScrollBehavior = reducedMotion ? "auto" : "smooth";
