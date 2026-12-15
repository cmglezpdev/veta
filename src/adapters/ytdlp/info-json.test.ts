import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { VetaError } from "../../domain/errors/veta-error.ts";
import { selectTrack } from "../../domain/video/track-selection.ts";
import { parseInfoJson } from "./info-json.ts";

function shapeErrorOf(payload: unknown): unknown {
  try {
    parseInfoJson(payload);
  } catch (error) {
    return error;
  }
  throw new Error("expected parseInfoJson to throw");
}

const REFERENCE = JSON.parse(
  readFileSync(new URL("./__fixtures__/info.json", import.meta.url), "utf8"),
) as Record<string, unknown>;

describe("parseInfoJson", () => {
  describe("against the reference payload", () => {
    const metadata = parseInfoJson(REFERENCE);

    // EXT-01: title, id, duration, uploader and the canonical URL.
    it("extracts the core metadata", () => {
      expect(metadata).toMatchObject({
        id: "1VqKUrxR2C8",
        title: "Building OpenCode with Dax Raad",
        durationSec: 4_861,
        uploader: "The Pragmatic Engineer",
        canonicalUrl: "https://www.youtube.com/watch?v=1VqKUrxR2C8",
      });
    });

    // EXT-02 / A1: chapters carry an END as well as a start. Chapter-aware
    // splitting is unimplementable without knowing where a chapter stops.
    it("extracts all 21 chapters with both boundaries", () => {
      expect(metadata.chapters).toHaveLength(21);
      expect(metadata.chapters.every((c) => c.endSec > c.startSec)).toBe(true);
      expect(metadata.chapters[0]).toEqual({ title: "Intro", startSec: 0, endSec: 423 });
    });

    it("returns chapters in ascending order", () => {
      const starts = metadata.chapters.map((c) => c.startSec);
      expect(starts).toEqual([...starts].sort((a, b) => a - b));
    });

    // EXT-04: `info.language` is a locale and caption keys are base subtags.
    // Comparing them raw finds nothing, which is what makes a selector fall
    // through to "first key in the map".
    it("normalizes the spoken language from a locale to a base subtag", () => {
      expect(REFERENCE["language"]).toBe("en-US");
      expect(metadata.originalLanguage).toBe("en");
    });

    it("flattens both caption maps into one track list", () => {
      expect(metadata.captionTracks.map((t) => t.sourceKey).sort()).toEqual([
        "de",
        "en",
        "en-orig",
        "es",
        "fr",
      ]);
      // This video has no authored tracks at all.
      expect(metadata.captionTracks.every((t) => t.kind === "asr")).toBe(true);
    });

    // D20: a track is a translation iff its media URL carries the marker.
    it("identifies which tracks are machine translations", () => {
      const byKey = new Map(metadata.captionTracks.map((t) => [t.sourceKey, t]));
      expect(byKey.get("en")?.isTranslation).toBe(false);
      expect(byKey.get("en-orig")?.isTranslation).toBe(false);
      expect(byKey.get("es")?.isTranslation).toBe(true);
      expect(byKey.get("fr")?.isTranslation).toBe(true);
    });

    // The contrapositive, which catches a parser that stops reading the query
    // string early and reports every track as original.
    it("marks no track original whose own URL says otherwise", () => {
      const maps = [REFERENCE["subtitles"], REFERENCE["automatic_captions"]]
        .filter((m): m is Record<string, unknown> => typeof m === "object" && m !== null)
        .flatMap((m) => Object.entries(m));

      const rawlyTranslated = new Set(
        maps
          .filter(([, formats]) =>
            (formats as { url?: string }[]).some((f) => String(f.url ?? "").includes("tlang=")),
          )
          .map(([key]) => key),
      );

      const wronglyOriginal = metadata.captionTracks.filter(
        (t) => t.isTranslation === false && rawlyTranslated.has(t.sourceKey),
      );
      expect(wronglyOriginal).toEqual([]);
      expect(rawlyTranslated.size).toBeGreaterThan(0);
    });

    it("carries the original marker and the display name", () => {
      const orig = metadata.captionTracks.find((t) => t.sourceKey === "en-orig");
      expect(orig?.isOriginalMarker).toBe(true);
      expect(orig?.displayName).toBeTruthy();
      expect(metadata.captionTracks.find((t) => t.sourceKey === "en")?.isOriginalMarker).toBe(
        false,
      );
    });

  });

  describe("caption tracks in degraded payloads", () => {
    it("reports an unreadable URL as undeterminable rather than original", () => {
      const { captionTracks } = parseInfoJson({
        id: "x",
        title: "t",
        automatic_captions: { en: [{ ext: "json3", url: "not a url" }] },
      });
      expect(captionTracks[0]?.isTranslation).toBeNull();
    });

    it("reports a missing URL as undeterminable", () => {
      const { captionTracks } = parseInfoJson({
        id: "x",
        title: "t",
        automatic_captions: { en: [{ ext: "json3" }] },
      });
      expect(captionTracks[0]?.isTranslation).toBeNull();
    });

    it("keeps reading formats past one it cannot parse", () => {
      const { captionTracks } = parseInfoJson({
        id: "x",
        title: "t",
        automatic_captions: {
          es: [{ ext: "srt", url: "://broken" }, { ext: "json3", url: "https://x/y?tlang=es" }],
        },
      });
      expect(captionTracks[0]?.isTranslation).toBe(true);
    });

    it("treats absent caption maps as no tracks", () => {
      expect(parseInfoJson({ id: "x", title: "t" }).captionTracks).toEqual([]);
    });

    it("distinguishes authored tracks from generated ones", () => {
      const { captionTracks } = parseInfoJson({
        id: "x",
        title: "t",
        subtitles: { en: [{ ext: "json3", url: "https://x/y" }] },
        automatic_captions: { fr: [{ ext: "json3", url: "https://x/y?tlang=fr" }] },
      });
      expect(captionTracks.map((t) => [t.sourceKey, t.kind])).toEqual([
        ["en", "manual"],
        ["fr", "asr"],
      ]);
    });

    // R-001: yt-dlp injects a chat-replay stream into `subtitles` for stream
    // VODs. Taken as a manual track it outranks real ASR, and yt-dlp then
    // writes `source.live_chat.json`, never the json3 the adapter renames.
    it("drops the live_chat pseudo-subtitle so selection falls to real captions", () => {
      const metadata = parseInfoJson({
        id: "x",
        title: "t",
        language: "en",
        subtitles: {
          live_chat: [
            {
              url: "https://www.youtube.com/watch?v=x&bpctr=9999999999&has_verified=1",
              video_id: "x",
              ext: "json",
              protocol: "youtube_live_chat_replay",
            },
          ],
        },
        automatic_captions: {
          "en-orig": [{ ext: "json3", url: "https://x/y?lang=en" }],
          es: [{ ext: "json3", url: "https://x/y?lang=en&tlang=es" }],
        },
      });

      expect(metadata.captionTracks.map((t) => t.sourceKey)).toEqual(["en-orig", "es"]);
      expect(selectTrack(metadata.captionTracks, metadata.originalLanguage).track.sourceKey).toBe(
        "en-orig",
      );
    });

    it("drops the live_chat key even if it ever advertised json3", () => {
      const { captionTracks } = parseInfoJson({
        id: "x",
        title: "t",
        subtitles: { live_chat: [{ ext: "json3", url: "https://x/y" }] },
      });
      expect(captionTracks).toEqual([]);
    });

    it("drops any entry that cannot be fetched as json3", () => {
      const { captionTracks } = parseInfoJson({
        id: "x",
        title: "t",
        subtitles: {
          en: [{ ext: "vtt", url: "https://x/y" }, { ext: "json3", url: "https://x/y" }],
          rechat: [{ ext: "json", url: "https://x/y" }],
          empty: [],
        },
      });
      expect(captionTracks.map((t) => t.sourceKey)).toEqual(["en"]);
    });

    it("reports no spoken language rather than inventing one", () => {
      expect(parseInfoJson({ id: "x", title: "t" }).originalLanguage).toBeNull();
    });
  });

  it("sorts chapters the source handed over out of order", () => {
    const { chapters } = parseInfoJson({
      id: "x",
      title: "t",
      duration: 300,
      chapters: [
        { title: "second", start_time: 100, end_time: 200 },
        { title: "first", start_time: 0, end_time: 100 },
      ],
    });
    expect(chapters.map((c) => c.title)).toEqual(["first", "second"]);
  });

  it("closes a final chapter with no end at the video's duration", () => {
    const { chapters } = parseInfoJson({
      id: "x",
      title: "t",
      duration: 300,
      chapters: [{ title: "only", start_time: 30 }],
    });
    expect(chapters[0]).toEqual({ title: "only", startSec: 30, endSec: 300 });
  });

  it("skips a chapter entry with no start at all", () => {
    const { chapters } = parseInfoJson({
      id: "x",
      title: "t",
      chapters: [{ title: "nowhere" }, { title: "real", start_time: 10 }],
    });
    expect(chapters.map((c) => c.title)).toEqual(["real"]);
  });

  it("names an untitled chapter rather than dropping it", () => {
    const { chapters } = parseInfoJson({
      id: "x",
      title: "t",
      chapters: [{ start_time: 0, end_time: 10 }],
    });
    expect(chapters[0]?.title).toBe("Untitled");
  });

  // EXT-02: a video without chapters is normal input, not a failure.
  it("treats an absent chapter list as an empty one", () => {
    expect(parseInfoJson({ id: "x", title: "t" }).chapters).toEqual([]);
    expect(parseInfoJson({ id: "x", title: "t", chapters: null }).chapters).toEqual([]);
  });

  it("reports absent optional fields as null rather than guessing", () => {
    expect(parseInfoJson({ id: "x", title: "t" })).toMatchObject({
      uploader: null,
      thumbnailUrl: null,
      canonicalUrl: null,
      durationSec: 0,
    });
  });

  // NFR-8: a payload whose shape moved upstream must fail at the boundary,
  // not as a TypeError three layers down.
  it.each([{ title: "t" }, { id: "x" }, { id: "", title: "t" }])(
    "fails at the boundary when the payload lost its identity fields: %j",
    (payload) => {
      const error = shapeErrorOf(payload);
      expect(error).toBeInstanceOf(VetaError);
      expect(error).toMatchObject({
        code: "PAYLOAD_SHAPE_CHANGED",
        message: expect.stringMatching(/missing id or title/),
      });
    },
  );

  it.each([null, [], "string"])("rejects a payload that is not an object: %j", (payload) => {
    const error = shapeErrorOf(payload);
    expect(error).toBeInstanceOf(VetaError);
    expect(error).toMatchObject({
      code: "PAYLOAD_SHAPE_CHANGED",
      message: expect.stringMatching(/not an object/),
    });
  });
});
