/**
 * Parsing of yt-dlp's `--write-info-json` payload. Along with `json3.ts`,
 * this is the only place in the codebase that knows yt-dlp's field names.
 */
import { VetaError } from "../../domain/errors/veta-error.ts";
import { asNumber, asString, isRecord } from "../../domain/json.ts";
import { baseSubtag, isOriginalMarker } from "../../domain/video/lang.ts";
import type {
  CaptionKind,
  CaptionTrack,
  Chapter,
  VideoMetadata,
} from "../../domain/video/metadata.ts";

function parseChapters(value: unknown, durationSec: number): Chapter[] {
  if (!Array.isArray(value)) return [];

  const chapters: Chapter[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const startSec = asNumber(entry["start_time"]);
    if (startSec === null) continue;
    chapters.push({
      title: asString(entry["title"]) ?? "Untitled",
      startSec,
      endSec: asNumber(entry["end_time"]) ?? durationSec,
    });
  }

  // Sorted defensively: nothing guarantees the source ordering, and every
  // consumer assumes chapters ascend.
  return chapters.sort((a, b) => a.startSec - b.startSec);
}

/**
 * Whether a caption's media URL says the content is machine-translated.
 *
 * `tlang` is YouTube's own marker for "translate this track into that
 * language", so it states the property directly. The alternatives are worse in
 * ways worth recording: the display name contains "(Original)" only because the
 * request carried `hl=en`, and matching it breaks under a different interface
 * locale; the `-orig` key suffix identifies the original track but cannot tell
 * you that `es` is a translation of it.
 *
 * Returns `null` rather than a guess when the URL is missing or unparseable —
 * see `CaptionTrack.isTranslation`.
 */
function detectTranslation(formats: readonly unknown[]): boolean | null {
  for (const format of formats) {
    if (!isRecord(format)) continue;
    const url = asString(format["url"]);
    if (url === null) continue;
    try {
      return new URL(url).searchParams.has("tlang");
    } catch {
      // A URL we cannot parse tells us nothing; keep looking at the others.
    }
  }
  return null;
}

function displayNameOf(formats: readonly unknown[]): string | null {
  for (const format of formats) {
    if (isRecord(format)) {
      const name = asString(format["name"]);
      if (name !== null) return name;
    }
  }
  return null;
}

/** The only caption format the source adapter ever fetches (`--sub-format json3`). */
const CAPTION_FORMAT = "json3";

/** yt-dlp's chat-replay stream, injected into `subtitles` for stream VODs. */
const LIVE_CHAT_KEY = "live_chat";

function hasCaptionFormat(formats: readonly unknown[]): boolean {
  return formats.some((format) => isRecord(format) && asString(format["ext"]) === CAPTION_FORMAT);
}

/**
 * Flatten one of yt-dlp's caption maps into tracks.
 *
 * yt-dlp puts non-caption entries in these maps too (`live_chat`, whose only
 * format is `ext: "json"`). A key that cannot be fetched as json3 is not a
 * track: selecting it would ask yt-dlp for a file it never writes.
 */
function parseCaptionMap(value: unknown, kind: CaptionKind): CaptionTrack[] {
  if (!isRecord(value)) return [];

  const tracks: CaptionTrack[] = [];
  for (const [sourceKey, formats] of Object.entries(value)) {
    if (sourceKey === LIVE_CHAT_KEY) continue;
    if (!Array.isArray(formats) || !hasCaptionFormat(formats)) continue;
    tracks.push({
      sourceKey,
      baseLanguage: baseSubtag(sourceKey),
      kind,
      displayName: displayNameOf(formats),
      isOriginalMarker: isOriginalMarker(sourceKey),
      isTranslation: detectTranslation(formats),
    });
  }
  return tracks;
}

export function parseInfoJson(raw: unknown): VideoMetadata {
  if (!isRecord(raw)) {
    throw new VetaError("PAYLOAD_SHAPE_CHANGED", "info.json payload is not an object.");
  }

  const id = asString(raw["id"]);
  const title = asString(raw["title"]);
  if (id === null || title === null) {
    // A payload missing these is a shape change upstream, not a video we can
    // partially handle.
    throw new VetaError("PAYLOAD_SHAPE_CHANGED", "info.json is missing id or title.");
  }

  const durationSec = asNumber(raw["duration"]) ?? 0;
  const language = asString(raw["language"]);

  return {
    id,
    title,
    durationSec,
    uploader: asString(raw["uploader"]),
    thumbnailUrl: asString(raw["thumbnail"]),
    canonicalUrl: asString(raw["webpage_url"]),
    chapters: parseChapters(raw["chapters"], durationSec),
    // A locale, normalized to a base subtag so it can be compared against
    // caption keys at all: `en-US` never equals `en`.
    originalLanguage: language === null ? null : baseSubtag(language),
    captionTracks: [
      ...parseCaptionMap(raw["subtitles"], "manual"),
      ...parseCaptionMap(raw["automatic_captions"], "asr"),
    ],
  };
}
