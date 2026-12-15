import { describe, expect, it } from "vitest";
import { createRunRecord, type RunRecord } from "./run-record.ts";
import { firstIncompleteStep, reopenFrom, reopenStaleSteps } from "./resume.ts";
import { STEP_ORDER, type StepName, type StepStatus } from "./steps.ts";

function recordWithSteps(steps: Partial<Record<StepName, StepStatus>>): RunRecord {
  const base = createRunRecord({
    externalId: "abc12345678",
    dirName: "sample-video",
    selectedTrack: null,
  });
  return {
    ...base,
    steps: { ...base.steps, ...steps },
  };
}

describe("firstIncompleteStep", () => {
  it("returns metadata_fetched when all steps are pending", () => {
    const record = recordWithSteps({});
    expect(firstIncompleteStep(record)).toBe("metadata_fetched");
  });

  it("returns captions_downloaded when steps 1–2 are complete and step 3 is pending", () => {
    const record = recordWithSteps({
      metadata_fetched: "complete",
      thumbnail_downloaded: "complete",
      captions_downloaded: "pending",
    });
    expect(firstIncompleteStep(record)).toBe("captions_downloaded");
  });

  it("treats skipped steps as terminal and continues to the next pending step", () => {
    const record = recordWithSteps({
      metadata_fetched: "complete",
      thumbnail_downloaded: "skipped",
      captions_downloaded: "pending",
    });
    expect(firstIncompleteStep(record)).toBe("captions_downloaded");
  });

  it("returns null when every step is complete or skipped", () => {
    const record = recordWithSteps({
      metadata_fetched: "complete",
      thumbnail_downloaded: "skipped",
      captions_downloaded: "complete",
      transcript_normalized: "complete",
      prompt_generated: "skipped",
    });
    expect(firstIncompleteStep(record)).toBeNull();
  });

  it("walks STEP_ORDER left to right", () => {
    for (let index = 0; index < STEP_ORDER.length; index += 1) {
      const steps = Object.fromEntries(
        STEP_ORDER.map((step, stepIndex) => [
          step,
          stepIndex < index ? "complete" : stepIndex === index ? "pending" : "pending",
        ]),
      ) as Record<StepName, StepStatus>;

      expect(firstIncompleteStep(recordWithSteps(steps))).toBe(STEP_ORDER[index]);
    }
  });
});

describe("reopenFrom", () => {
  it("marks the step and every later one pending, leaving earlier ones alone", () => {
    const record = recordWithSteps(Object.fromEntries(STEP_ORDER.map((step) => [step, "complete"])));
    const reopened = reopenFrom(record, "captions_downloaded");

    expect(reopened.steps).toEqual({
      metadata_fetched: "complete",
      thumbnail_downloaded: "complete",
      captions_downloaded: "pending",
      transcript_normalized: "pending",
      prompt_generated: "pending",
    });
    expect(record.steps.captions_downloaded).toBe("complete");
  });
});

describe("reopenStaleSteps", () => {
  const finished: RunRecord = {
    ...recordWithSteps(Object.fromEntries(STEP_ORDER.map((step) => [step, "complete"]))),
    selectedTrack: "en-orig",
  };
  const request = { selectedTrack: null, promptTarget: "sample-video" };

  it("leaves a record that still answers the request untouched", () => {
    expect(reopenStaleSteps(finished, request, "sample-video")).toBe(finished);
    expect(reopenStaleSteps(finished, { ...request, selectedTrack: "en-orig" }, "sample-video")).toBe(finished);
  });

  it("reopens captions onward when the request resolves to a different track", () => {
    const reopened = reopenStaleSteps(finished, { ...request, selectedTrack: "es" }, "sample-video");
    expect(firstIncompleteStep(reopened)).toBe("captions_downloaded");
  });

  it("reopens only the prompt when it names a different notes folder", () => {
    const reopened = reopenStaleSteps(finished, { ...request, promptTarget: "list/01-sample-video" }, "sample-video");
    expect(firstIncompleteStep(reopened)).toBe("prompt_generated");
  });

  it("reopens the prompt when the file is gone", () => {
    expect(firstIncompleteStep(reopenStaleSteps(finished, request, null))).toBe("prompt_generated");
  });

  it("keeps a legacy skipped prompt skipped rather than inventing one", () => {
    const legacy = { ...finished, steps: { ...finished.steps, prompt_generated: "skipped" as const } };
    expect(reopenStaleSteps(legacy, { ...request, promptTarget: "list/01-sample-video" }, null)).toBe(legacy);
  });
});
