import { mkdir, readFile, readdir, rename, stat } from "node:fs/promises";
import path from "node:path";
import { VetaError } from "../../domain/errors/veta-error.ts";
import type { CaptionTrack, VideoMetadata } from "../../domain/video/metadata.ts";
import type {
  ExtractionSourcePort,
  RawArtifact,
  SourceHealth,
  SourceIdentity,
  WorkDir,
} from "../../ports/extraction-source.ts";
import { resolveYtDlpBinary } from "./binary.ts";
import { snippet } from "./diagnose.ts";
import { parseInfoJson } from "./info-json.ts";
import { invokeYtDlp } from "./invoke.ts";
import { parseJson3 } from "./json3.ts";

const SOURCE_ID = "yt-dlp";
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const SAFE_SOURCE_KEY = /^[A-Za-z0-9_-]+$/;
const INFO_REL_PATH = "raw/info.json";
/** Same shape the store's reset knows: the cover keeps the source's extension. */
const COVER_NAME = /^cover\.[a-z0-9]+$/i;
/** What `--write-thumbnail` leaves under the `raw/source` output stem. */
const PRODUCED_THUMBNAIL = /^source\.[a-z0-9]+$/i;

function captionsRelPath(track: CaptionTrack): string {
  return `raw/captions.${track.sourceKey}.json3`;
}

function canonicalUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

function videoIdFromUrl(input: string): string | null {
  try {
    const url = new URL(input);
    const hostname = url.hostname.toLowerCase().replace(/^www\./, "");

    if (hostname === "youtu.be") {
      return url.pathname.split("/").filter(Boolean)[0] ?? null;
    }

    if (hostname !== "youtube.com" && hostname !== "m.youtube.com") return null;
    if (url.pathname === "/watch") return url.searchParams.get("v");

    const [kind, id] = url.pathname.split("/").filter(Boolean);
    return kind === "shorts" || kind === "embed" ? (id ?? null) : null;
  } catch {
    return null;
  }
}

function rawArtifact(relPath: string, bytes: number): RawArtifact {
  return { relPath, bytes };
}

async function readJson(file: string): Promise<unknown> {
  const text = await readFile(file, "utf8");
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new VetaError("PAYLOAD_SHAPE_CHANGED", `${path.basename(file)} is not valid JSON.`, {
      cause: error,
    });
  }
}

async function exists(file: string): Promise<boolean> {
  try {
    await stat(file);
    return true;
  } catch {
    return false;
  }
}

export class YtDlpExtractionSource implements ExtractionSourcePort {
  readonly sourceId = SOURCE_ID;

  async identify(input: string): Promise<SourceIdentity> {
    const normalized = input.trim();
    const candidate = VIDEO_ID.test(normalized) ? normalized : videoIdFromUrl(normalized);
    if (candidate === null || !VIDEO_ID.test(candidate)) {
      throw new VetaError(
        "INPUT_UNRECOGNIZED",
        "Expected a YouTube URL or an 11-character YouTube video id.",
      );
    }

    return {
      sourceId: SOURCE_ID,
      externalId: candidate,
      canonicalUrl: canonicalUrl(candidate),
    };
  }

  async fetchMetadata(
    identity: SourceIdentity,
    workDir: WorkDir,
  ): Promise<{ metadata: VideoMetadata; raw: RawArtifact }> {
    const rawDir = path.join(workDir, "raw");
    await mkdir(rawDir, { recursive: true });
    const binary = await resolveYtDlpBinary();
    const outputStem = path.join("raw", "source");

    const result = await invokeYtDlp(
      binary.path,
      [
        "--no-playlist",
        "--skip-download",
        "--no-progress",
        "--write-info-json",
        "--socket-timeout",
        "30",
        "-o",
        outputStem,
        "--",
        identity.canonicalUrl ?? canonicalUrl(identity.externalId),
      ],
      { cwd: workDir },
    );

    const produced = path.join(workDir, `${outputStem}.info.json`);
    // yt-dlp can exit 0 having written nothing; that is drift, not a missing file.
    if (!(await exists(produced))) {
      throw new VetaError(
        "EXTRACTION_DRIFT",
        `yt-dlp exited successfully but wrote no info.json: ${snippet(result.stderr || result.stdout)}`,
      );
    }
    const destination = path.join(rawDir, "info.json");
    await rename(produced, destination);
    const file = await stat(destination);

    return {
      metadata: parseInfoJson(await readJson(destination)),
      raw: rawArtifact(INFO_REL_PATH, file.size),
    };
  }

  async loadMetadata(
    workDir: WorkDir,
  ): Promise<{ metadata: VideoMetadata; raw: RawArtifact } | null> {
    // Any failure — missing file, truncated JSON, drifted shape — means the
    // same thing to the caller: nothing usable here, fetch instead.
    try {
      const destination = path.join(workDir, INFO_REL_PATH);
      const file = await stat(destination);
      return {
        metadata: parseInfoJson(await readJson(destination)),
        raw: rawArtifact(INFO_REL_PATH, file.size),
      };
    } catch {
      return null;
    }
  }

  async fetchThumbnail(
    metadata: VideoMetadata,
    workDir: WorkDir,
  ): Promise<{ file: RawArtifact } | null> {
    // Best effort by contract: a package without its cover is still a
    // package, so every failure here — yt-dlp, filesystem, anything —
    // degrades to null and the run carries on.
    try {
      // A cover already at the package root answers a resume without the
      // network; its extension was the source's choice, so scan for the shape.
      const existing = (await readdir(workDir)).find((entry) => COVER_NAME.test(entry));
      if (existing !== undefined) {
        const file = await stat(path.join(workDir, existing));
        return { file: rawArtifact(existing, file.size) };
      }

      if (metadata.thumbnailUrl === null) return null;
      // The id comes from a payload, possibly one read back from disk; only a
      // well-formed id may shape the argv.
      if (!VIDEO_ID.test(metadata.id)) return null;

      const rawDir = path.join(workDir, "raw");
      await mkdir(rawDir, { recursive: true });
      const binary = await resolveYtDlpBinary();
      const outputStem = path.join("raw", "source");

      await invokeYtDlp(
        binary.path,
        [
          "--no-playlist",
          "--skip-download",
          "--no-progress",
          "--write-thumbnail",
          "--socket-timeout",
          "30",
          "-o",
          `thumbnail:${outputStem}`,
          "--",
          canonicalUrl(metadata.id),
        ],
        { cwd: workDir },
      );

      // yt-dlp picks the extension, so find whatever `raw/source.<ext>` appeared.
      const produced = (await readdir(rawDir)).find((entry) => PRODUCED_THUMBNAIL.test(entry));
      if (produced === undefined) return null;

      const relPath = `cover${path.extname(produced)}`;
      const destination = path.join(workDir, relPath);
      await rename(path.join(rawDir, produced), destination);
      const file = await stat(destination);

      return { file: rawArtifact(relPath, file.size) };
    } catch {
      return null;
    }
  }

  async fetchCaptions(
    identity: SourceIdentity,
    track: CaptionTrack,
    workDir: WorkDir,
  ): Promise<{ document: ReturnType<typeof parseJson3>; raw: RawArtifact }> {
    if (!SAFE_SOURCE_KEY.test(track.sourceKey)) {
      throw new VetaError("PAYLOAD_SHAPE_CHANGED", "Caption track key is not filesystem-safe.");
    }

    const rawDir = path.join(workDir, "raw");
    await mkdir(rawDir, { recursive: true });
    const binary = await resolveYtDlpBinary();
    const outputStem = path.join("raw", "source");
    const writeFlag = track.kind === "manual" ? "--write-subs" : "--write-auto-subs";

    const result = await invokeYtDlp(
      binary.path,
      [
        "--no-playlist",
        "--skip-download",
        "--no-progress",
        writeFlag,
        "--sub-langs",
        track.sourceKey,
        "--sub-format",
        "json3",
        "--socket-timeout",
        "30",
        "-o",
        outputStem,
        "--",
        identity.canonicalUrl ?? canonicalUrl(identity.externalId),
      ],
      { cwd: workDir },
    );

    const produced = path.join(workDir, `${outputStem}.${track.sourceKey}.json3`);
    // yt-dlp only warns, and exits 0, when it cannot serve a requested language.
    if (!(await exists(produced))) {
      throw new VetaError(
        "LANGUAGE_UNAVAILABLE",
        `yt-dlp wrote no json3 captions for "${track.sourceKey}": ${snippet(result.stderr || result.stdout)}`,
      );
    }
    const relPath = captionsRelPath(track);
    const destination = path.join(workDir, relPath);
    await rename(produced, destination);
    const file = await stat(destination);

    return {
      document: parseJson3(await readJson(destination)),
      raw: rawArtifact(relPath, file.size),
    };
  }

  async loadCaptions(
    track: CaptionTrack,
    workDir: WorkDir,
  ): Promise<{ document: ReturnType<typeof parseJson3>; raw: RawArtifact } | null> {
    if (!SAFE_SOURCE_KEY.test(track.sourceKey)) return null;

    try {
      const relPath = captionsRelPath(track);
      const destination = path.join(workDir, relPath);
      const file = await stat(destination);
      return {
        document: parseJson3(await readJson(destination)),
        raw: rawArtifact(relPath, file.size),
      };
    } catch {
      return null;
    }
  }

  async health(): Promise<SourceHealth> {
    try {
      const binary = await resolveYtDlpBinary();
      return {
        sourceId: SOURCE_ID,
        ready: true,
        summary: `yt-dlp ${binary.version} is ready.`,
        details: [
          { label: "source", value: binary.source },
          { label: "binary", value: binary.path },
          { label: "version", value: binary.version },
        ],
        warnings: [],
      };
    } catch (error) {
      return {
        sourceId: SOURCE_ID,
        ready: false,
        summary: "yt-dlp is not ready.",
        details: [],
        warnings: [
          {
            code: error instanceof VetaError ? error.code : "UNKNOWN",
            message: error instanceof Error ? error.message : String(error),
          },
        ],
      };
    }
  }
}
