import type { RunRecord } from "./run-record.ts";
import { STEP_ORDER, type StepName } from "./steps.ts";

/**
 * First step that still needs work, or null when every step is terminal.
 *
 * `complete` and `skipped` are both treated as finished; only `pending` blocks
 * resume.
 */
export function firstIncompleteStep(record: RunRecord): StepName | null {
  for (const step of STEP_ORDER) {
    if (record.steps[step] === "pending") {
      return step;
    }
  }
  return null;
}

/** Mark `from` and every later step pending again, so resume redoes them. */
export function reopenFrom(record: RunRecord, from: StepName): RunRecord {
  const steps = { ...record.steps };
  for (const step of STEP_ORDER.slice(STEP_ORDER.indexOf(from))) {
    steps[step] = "pending";
  }
  return { ...record, steps };
}

/** What the current invocation asks of a stored run. */
export type RunRequest = {
  /** Caption track key the request resolves to, or null when any recorded track will do. */
  readonly selectedTrack: string | null;
  /** Notes folder the prompt must name. */
  readonly promptTarget: string;
};

/**
 * Reopen the steps whose output no longer matches the request: a different
 * track reopens from captions, a different notes folder only the prompt. A
 * legacy run with a skipped prompt and no file stays as it is.
 */
export function reopenStaleSteps(
  record: RunRecord,
  request: RunRequest,
  storedPromptTarget: string | null,
): RunRecord {
  if (request.selectedTrack !== null && request.selectedTrack !== record.selectedTrack) {
    return reopenFrom(record, "captions_downloaded");
  }
  const legacyWithoutPrompt = record.steps.prompt_generated === "skipped" && storedPromptTarget === null;
  if (!legacyWithoutPrompt && storedPromptTarget !== request.promptTarget) {
    return reopenFrom(record, "prompt_generated");
  }
  return record;
}
