import { VetaError } from "../../domain/errors/veta-error.ts";
import { isRecord } from "../../domain/json.ts";
import type { CaptionCue, CaptionDocument } from "../../domain/transcript/cue.ts";

/**
 * The json3 wire format. Names here are YouTube's, and this file is the only
 * place in the codebase allowed to know them.
 */
type Json3Segment = {
  readonly utf8: string;
  /** Offset from the event's start to this segment's onset. */
  readonly tOffsetMs: number;
};

function shapeError(detail: string): VetaError {
  return new VetaError("PAYLOAD_SHAPE_CHANGED", `json3 payload: ${detail}.`);
}

/** An optional timing field: absent means 0, present must be a finite number. */
function optionalNumber(record: Record<string, unknown>, key: string): number {
  const value = record[key];
  if (value === undefined) return 0;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw shapeError(`${key} is not a finite number`);
  }
  return value;
}

function parseSegment(value: unknown): Json3Segment {
  if (!isRecord(value)) throw shapeError("segment is not an object");
  const utf8 = value["utf8"];
  if (utf8 !== undefined && typeof utf8 !== "string") throw shapeError("utf8 is not a string");
  return { utf8: utf8 ?? "", tOffsetMs: optionalNumber(value, "tOffsetMs") };
}

/**
 * Turn a raw json3 payload into normalized cues.
 *
 * `dDurationMs` is present on every content event and is tempting to use as
 * the cue's end. It is the display window, which overlaps the following cue,
 * so using it makes every gap negative. The end of a cue is taken instead
 * from the onset of its last word.
 */
export function parseJson3(raw: unknown): CaptionDocument {
  if (!isRecord(raw) || !Array.isArray(raw["events"])) {
    throw shapeError("no events array");
  }

  const parsed: CaptionCue[] = [];

  for (const event of raw["events"] as readonly unknown[]) {
    if (!isRecord(event)) throw shapeError("event is not an object");
    const rawSegments = event["segs"];
    if (rawSegments === undefined) continue;
    if (!Array.isArray(rawSegments)) throw shapeError("segs is not an array");
    if (rawSegments.length === 0) continue;
    const segments = rawSegments.map(parseSegment);

    // Segments carry their own leading spacing, so they are concatenated
    // as-is. Joining them with a space would double every space.
    const rawText = segments.map((segment) => segment.utf8).join("");
    const text = rawText.replace(/\s+/g, " ").trim();
    if (text === "") continue; // spacer event between captions

    const startMs = optionalNumber(event, "tStartMs");

    let lastWordOffsetMs = 0;
    for (const segment of segments) {
      if (segment.utf8.trim() !== "") {
        lastWordOffsetMs = segment.tOffsetMs;
      }
    }

    parsed.push({ startMs, endMs: startMs + lastWordOffsetMs, text });
  }

  // Guarantee monotonicity so nothing downstream has to defend against a
  // malformed payload, and count every correction as a drift signal.
  let clampCount = 0;
  const cues: CaptionCue[] = parsed.map((cue, i) => {
    const next = parsed[i + 1];
    const ceiling = next === undefined ? cue.endMs : Math.min(cue.endMs, next.startMs);
    const endMs = Math.max(ceiling, cue.startMs);
    if (endMs !== cue.endMs) clampCount += 1;
    return { ...cue, endMs };
  });

  return { cues, clampCount };
}
