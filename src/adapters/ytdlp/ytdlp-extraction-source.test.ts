import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { CaptionTrack } from "../../domain/video/metadata.ts";
import { asWorkDir } from "../../ports/extraction-source.ts";
import { resetBinaryCache } from "./binary.ts";
import { YtDlpExtractionSource } from "./ytdlp-extraction-source.ts";

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), "__fixtures__");
const INFO_FIXTURE = path.join(FIXTURES, "info.json");
const CAPTION_FIXTURE = path.join(FIXTURES, "captions.en.json3");
const THUMBNAIL_FIXTURE = path.join(FIXTURES, "thumbnail.png");

let root: string;
let binary: string;
let argsLog: string;
let previousBinaryPath: string | undefined;
let previousPath: string | undefined;
let previousThumbnailFail: string | undefined;
let previousNoOutput: string | undefined;

function shellQuote(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "veta-source-"));
  binary = path.join(root, "yt-dlp");
  argsLog = path.join(root, "args.log");
  previousBinaryPath = process.env["VETA_YTDLP_PATH"];
  previousPath = process.env["PATH"];
  previousThumbnailFail = process.env["VETA_FAKE_THUMBNAIL_FAIL"];
  previousNoOutput = process.env["VETA_FAKE_NO_OUTPUT"];

  const body = `#!/bin/sh
set -eu
output=''
language='en'
write_info=0
write_captions=0
write_thumbnail=0
for arg in "$@"; do printf '%s\\n' "$arg" >> ${shellQuote(argsLog)}; done
while [ "$#" -gt 0 ]; do
  case "$1" in
    --version) printf '%s\\n' '2026.07.31'; exit 0 ;;
    --write-info-json) write_info=1 ;;
    --write-subs|--write-auto-subs) write_captions=1 ;;
    --write-thumbnail) write_thumbnail=1 ;;
    --sub-langs) shift; language="$1" ;;
    -o) shift; output="$1" ;;
  esac
  shift
done
if [ -n "\${VETA_FAKE_NO_OUTPUT:-}" ]; then
  printf '%s\\n' "WARNING: [youtube] 1VqKUrxR2C8: $language subtitles not available for 1VqKUrxR2C8" >&2
  exit 0
fi
if [ "$write_info" -eq 1 ]; then
  cp ${shellQuote(INFO_FIXTURE)} "$output.info.json"
fi
if [ "$write_captions" -eq 1 ]; then
  cp ${shellQuote(CAPTION_FIXTURE)} "$output.$language.json3"
fi
if [ "$write_thumbnail" -eq 1 ]; then
  if [ -n "\${VETA_FAKE_THUMBNAIL_FAIL:-}" ]; then
    printf '%s\\n' 'ERROR: unable to download thumbnail' >&2
    exit 1
  fi
  cp ${shellQuote(THUMBNAIL_FIXTURE)} "\${output#thumbnail:}.png"
fi
`;
  await writeFile(binary, body, "utf8");
  await chmod(binary, 0o755);
  process.env["VETA_YTDLP_PATH"] = binary;
  delete process.env["VETA_FAKE_THUMBNAIL_FAIL"];
  delete process.env["VETA_FAKE_NO_OUTPUT"];
  resetBinaryCache();
});

afterEach(async () => {
  if (previousBinaryPath === undefined) delete process.env["VETA_YTDLP_PATH"];
  else process.env["VETA_YTDLP_PATH"] = previousBinaryPath;
  if (previousPath === undefined) delete process.env["PATH"];
  else process.env["PATH"] = previousPath;
  if (previousThumbnailFail === undefined) delete process.env["VETA_FAKE_THUMBNAIL_FAIL"];
  else process.env["VETA_FAKE_THUMBNAIL_FAIL"] = previousThumbnailFail;
  if (previousNoOutput === undefined) delete process.env["VETA_FAKE_NO_OUTPUT"];
  else process.env["VETA_FAKE_NO_OUTPUT"] = previousNoOutput;
  resetBinaryCache();
  await rm(root, { force: true, recursive: true });
});

const EN_TRACK: CaptionTrack = {
  sourceKey: "en",
  baseLanguage: "en",
  kind: "asr",
  displayName: "English",
  isOriginalMarker: false,
  isTranslation: false,
};

/** The argv lines the fake logged, one per argument, across every invocation. */
async function loggedArgs(): Promise<string[]> {
  return (await readFile(argsLog, "utf8")).split("\n").filter((line) => line !== "");
}

describe("YtDlpExtractionSource", () => {
  it.each([
    ["1VqKUrxR2C8", "1VqKUrxR2C8"],
    ["https://youtu.be/1VqKUrxR2C8?t=20", "1VqKUrxR2C8"],
    ["https://www.youtube.com/watch?v=1VqKUrxR2C8&list=abc", "1VqKUrxR2C8"],
    ["https://youtube.com/shorts/1VqKUrxR2C8", "1VqKUrxR2C8"],
  ])("identifies %s", async (input, externalId) => {
    const source = new YtDlpExtractionSource();

    await expect(source.identify(input)).resolves.toEqual({
      sourceId: "yt-dlp",
      externalId,
      canonicalUrl: `https://www.youtube.com/watch?v=${externalId}`,
    });
  });

  it("rejects non-YouTube input", async () => {
    const source = new YtDlpExtractionSource();

    await expect(source.identify("https://example.com/watch?v=1VqKUrxR2C8")).rejects.toMatchObject({
      code: "INPUT_UNRECOGNIZED",
    });
    await expect(source.identify("too-short")).rejects.toMatchObject({
      code: "INPUT_UNRECOGNIZED",
    });
  });

  it("fetches and parses metadata through the real fake executable", async () => {
    const source = new YtDlpExtractionSource();
    const workDir = asWorkDir(path.join(root, "work"));
    const identity = await source.identify("1VqKUrxR2C8");

    const result = await source.fetchMetadata(identity, workDir);

    expect(result.metadata).toMatchObject({
      id: "1VqKUrxR2C8",
      title: "Building OpenCode with Dax Raad",
    });
    expect(result.raw.relPath).toBe("raw/info.json");
    expect(result.raw.bytes).toBeGreaterThan(100);
    expect(await readFile(path.join(workDir, result.raw.relPath), "utf8")).toContain(
      '"id": "1VqKUrxR2C8"',
    );
  });

  it.each([
    ["asr", "--write-auto-subs"],
    ["manual", "--write-subs"],
  ] as const)("fetches and parses a %s caption track", async (kind, expectedFlag) => {
    const source = new YtDlpExtractionSource();
    const workDir = asWorkDir(path.join(root, `work-${kind}`));
    const identity = await source.identify("1VqKUrxR2C8");
    const track: CaptionTrack = {
      sourceKey: "en",
      baseLanguage: "en",
      kind,
      displayName: "English",
      isOriginalMarker: false,
      isTranslation: false,
    };

    const result = await source.fetchCaptions(identity, track, workDir);
    const invokedArgs = await readFile(argsLog, "utf8");

    // Sliced fixture: 50 content cues (see __fixtures__/FIXTURES.md).
    expect(result.document.cues.length).toBe(50);
    expect(result.document.clampCount).toBe(0);
    expect(result.raw.relPath).toBe("raw/captions.en.json3");
    expect(invokedArgs).toContain(expectedFlag);
    expect(invokedArgs).toContain("--sub-langs\nen");
    expect(invokedArgs).toContain("--sub-format\njson3");
    expect(invokedArgs).toContain("--socket-timeout\n30");
  });

  it("returns healthy binary details and never throws when resolution fails", async () => {
    const source = new YtDlpExtractionSource();

    await expect(source.health()).resolves.toMatchObject({
      sourceId: "yt-dlp",
      ready: true,
      details: expect.arrayContaining([
        { label: "source", value: "config" },
        { label: "version", value: "2026.07.31" },
      ]),
    });

    resetBinaryCache();
    process.env["VETA_YTDLP_PATH"] = path.join(root, "missing");
    process.env["PATH"] = "";
    const unavailable = await source.health();
    expect(unavailable.ready).toBe(false);
    expect(unavailable.summary).toMatch(/not ready/i);
  });

  it("downloads the thumbnail and renames it to cover at the package root", async () => {
    const source = new YtDlpExtractionSource();
    const workDir = asWorkDir(path.join(root, "work-thumbnail"));
    const identity = await source.identify("1VqKUrxR2C8");
    const { metadata } = await source.fetchMetadata(identity, workDir);

    const result = await source.fetchThumbnail(metadata, workDir);
    const invokedArgs = await readFile(argsLog, "utf8");

    // The extension is yt-dlp's choice, not ours; the fake always picks png.
    expect(result?.file.relPath).toBe("cover.png");
    expect(result?.file.bytes).toBeGreaterThan(0);
    expect(invokedArgs).toContain("--write-thumbnail");
    expect(invokedArgs).toContain("--skip-download");
    // The cover lives at the package root, not inside raw/.
    expect((await readFile(path.join(workDir, "cover.png"))).length).toBe(result?.file.bytes);
  });

  it("returns an existing cover without invoking yt-dlp again", async () => {
    const source = new YtDlpExtractionSource();
    const workDir = asWorkDir(path.join(root, "work-thumbnail-resume"));
    const identity = await source.identify("1VqKUrxR2C8");
    const { metadata } = await source.fetchMetadata(identity, workDir);
    const first = await source.fetchThumbnail(metadata, workDir);
    const argsBefore = await readFile(argsLog, "utf8");

    const second = await source.fetchThumbnail(metadata, workDir);

    expect(second).toEqual(first);
    expect(await readFile(argsLog, "utf8")).toBe(argsBefore);
  });

  it("returns null when the metadata names no thumbnail", async () => {
    const source = new YtDlpExtractionSource();
    const workDir = asWorkDir(path.join(root, "work-thumbnail-none"));
    const identity = await source.identify("1VqKUrxR2C8");
    const { metadata } = await source.fetchMetadata(identity, workDir);

    await expect(
      source.fetchThumbnail({ ...metadata, thumbnailUrl: null }, workDir),
    ).resolves.toBeNull();
  });

  it("returns null instead of throwing when the download fails", async () => {
    const source = new YtDlpExtractionSource();
    const workDir = asWorkDir(path.join(root, "work-thumbnail-fail"));
    const identity = await source.identify("1VqKUrxR2C8");
    const { metadata } = await source.fetchMetadata(identity, workDir);
    process.env["VETA_FAKE_THUMBNAIL_FAIL"] = "1";

    await expect(source.fetchThumbnail(metadata, workDir)).resolves.toBeNull();
  });

  it("loads metadata back from the raw file a fetch left behind", async () => {
    const source = new YtDlpExtractionSource();
    const workDir = asWorkDir(path.join(root, "work-load"));
    const identity = await source.identify("1VqKUrxR2C8");
    const fetched = await source.fetchMetadata(identity, workDir);

    const loaded = await source.loadMetadata(workDir);

    expect(loaded?.metadata).toEqual(fetched.metadata);
    expect(loaded?.raw).toEqual(fetched.raw);
  });

  it("returns null instead of guessing when there is no raw metadata", async () => {
    const source = new YtDlpExtractionSource();
    const workDir = asWorkDir(path.join(root, "work-empty"));

    await expect(source.loadMetadata(workDir)).resolves.toBeNull();
  });

  it("loads captions back from the raw file a fetch left behind", async () => {
    const source = new YtDlpExtractionSource();
    const workDir = asWorkDir(path.join(root, "work-load-captions"));
    const identity = await source.identify("1VqKUrxR2C8");
    const track: CaptionTrack = {
      sourceKey: "en",
      baseLanguage: "en",
      kind: "asr",
      displayName: "English",
      isOriginalMarker: false,
      isTranslation: false,
    };
    const fetched = await source.fetchCaptions(identity, track, workDir);

    const loaded = await source.loadCaptions(track, workDir);

    expect(loaded?.document).toEqual(fetched.document);
    expect(loaded?.raw).toEqual(fetched.raw);
  });

  it("returns null for a track never fetched and for a corrupt raw file", async () => {
    const source = new YtDlpExtractionSource();
    const workDir = asWorkDir(path.join(root, "work-load-miss"));
    const identity = await source.identify("1VqKUrxR2C8");
    const track: CaptionTrack = {
      sourceKey: "en",
      baseLanguage: "en",
      kind: "asr",
      displayName: "English",
      isOriginalMarker: false,
      isTranslation: false,
    };
    await source.fetchCaptions(identity, track, workDir);

    // A track whose raw file was never written has nothing to load.
    await expect(source.loadCaptions({ ...track, sourceKey: "fr" }, workDir)).resolves.toBeNull();

    // A truncated download is not a document; the caller must re-fetch.
    await writeFile(path.join(workDir, "raw", "captions.en.json3"), '{"events": [', "utf8");
    await expect(source.loadCaptions(track, workDir)).resolves.toBeNull();
  });

  // R-024: yt-dlp only warns, and exits 0, when it cannot serve a language.
  it("classifies a caption fetch that wrote no file as LANGUAGE_UNAVAILABLE", async () => {
    const source = new YtDlpExtractionSource();
    const workDir = asWorkDir(path.join(root, "work-captions-missing"));
    const identity = await source.identify("1VqKUrxR2C8");
    process.env["VETA_FAKE_NO_OUTPUT"] = "1";

    await expect(source.fetchCaptions(identity, EN_TRACK, workDir)).rejects.toMatchObject({
      name: "VetaError",
      code: "LANGUAGE_UNAVAILABLE",
      message: expect.stringContaining("en subtitles not available"),
    });
  });

  it("classifies a metadata fetch that wrote no file as EXTRACTION_DRIFT", async () => {
    const source = new YtDlpExtractionSource();
    const workDir = asWorkDir(path.join(root, "work-metadata-missing"));
    const identity = await source.identify("1VqKUrxR2C8");
    process.env["VETA_FAKE_NO_OUTPUT"] = "1";

    await expect(source.fetchMetadata(identity, workDir)).rejects.toMatchObject({
      name: "VetaError",
      code: "EXTRACTION_DRIFT",
      message: expect.stringContaining("WARNING:"),
    });
  });

  // R-025: no value reaches argv in a position yt-dlp could parse as an option.
  it("puts -- before the positional URL in every invocation", async () => {
    const source = new YtDlpExtractionSource();
    const workDir = asWorkDir(path.join(root, "work-argv"));
    const identity = await source.identify("1VqKUrxR2C8");
    const { metadata } = await source.fetchMetadata(identity, workDir);
    await source.fetchCaptions(identity, EN_TRACK, workDir);
    await source.fetchThumbnail(metadata, workDir);

    const args = await loggedArgs();
    const urlIndexes = args.flatMap((arg, i) => (arg.startsWith("https://") ? [i] : []));
    expect(urlIndexes).toHaveLength(3);
    for (const i of urlIndexes) {
      expect(args[i - 1]).toBe("--");
      expect(args[i]).toBe("https://www.youtube.com/watch?v=1VqKUrxR2C8");
    }
  });

  it("builds the thumbnail URL from the id, never from the payload's webpage_url", async () => {
    const source = new YtDlpExtractionSource();
    const workDir = asWorkDir(path.join(root, "work-thumbnail-tampered"));
    const identity = await source.identify("1VqKUrxR2C8");
    const { metadata } = await source.fetchMetadata(identity, workDir);
    await writeFile(argsLog, "", "utf8");

    const result = await source.fetchThumbnail(
      { ...metadata, canonicalUrl: "--exec=touch pwned" },
      workDir,
    );

    expect(result?.file.relPath).toBe("cover.png");
    const args = await loggedArgs();
    expect(args.some((arg) => arg.includes("--exec"))).toBe(false);
    expect(args.at(-1)).toBe("https://www.youtube.com/watch?v=1VqKUrxR2C8");
  });

  it("skips the thumbnail without invoking yt-dlp when the payload id is malformed", async () => {
    const source = new YtDlpExtractionSource();
    const workDir = asWorkDir(path.join(root, "work-thumbnail-bad-id"));
    const identity = await source.identify("1VqKUrxR2C8");
    const { metadata } = await source.fetchMetadata(identity, workDir);
    await writeFile(argsLog, "", "utf8");

    await expect(
      source.fetchThumbnail({ ...metadata, id: "--exec=touch" }, workDir),
    ).resolves.toBeNull();
    expect(await loggedArgs()).toEqual([]);
  });
});
