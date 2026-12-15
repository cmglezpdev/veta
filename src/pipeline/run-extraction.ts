import path from "node:path";
import { isVetaError, VetaError } from "../domain/errors/veta-error.ts";
import { buildNotesPrompt, promptNotesFolder } from "../domain/prompt/build-prompt.ts";
import { createRunRecord, type RunRecord, withStep } from "../domain/run/run-record.ts";
import { firstIncompleteStep, reopenStaleSteps } from "../domain/run/resume.ts";
import { assignChapters } from "../domain/transcript/chapters.ts";
import { renderTranscript } from "../domain/transcript/render.ts";
import { segmentParagraphs } from "../domain/transcript/segment.ts";
import type { CaptionTrack, VideoMetadata } from "../domain/video/metadata.ts";
import { slugify, slugifyWithId } from "../domain/video/slug.ts";
import { selectTrack } from "../domain/video/track-selection.ts";
import type { ExtractionSourcePort, WorkDir } from "../ports/extraction-source.ts";
import type { StorePort } from "../ports/store.ts";
import type { ProgressListener } from "./progress.ts";

const TRANSCRIPT_FILE = "transcript.md";
const PROMPT_FILE = "prompt.md";

export type RunExtractionOptions = {
  /** `--lang` equivalent; null runs the FR-4 automatic rule. */
  readonly preferredLang?: string | null;
  /**
   * `--force` equivalent: discard prior progress and artifacts and re-extract.
   * The package directory itself survives — only names veta writes are reset.
   */
  readonly force?: boolean;
  /**
   * Source of `createdAt` / `updatedAt` stamps.
   *
   * Injected rather than read from `Date` directly so a test can assert the
   * ordering of saves without freezing global time.
   */
  readonly now?: () => string;
  /**
   * Called synchronously as phases start and finish. Deliberately not wrapped
   * in try/catch: a listener that throws is a wiring bug, and swallowing it
   * would leave the run silently half-observed.
   */
  readonly onProgress?: ProgressListener;
  /**
   * Overrides the notes folder name baked into `prompt.md`. Receives the
   * resolved package `dirName`; defaults to identity. Lets a playlist run
   * nest a member's notes under `<playlist>/NN-<slug>` without touching
   * anything else about this run.
   */
  readonly packageName?: (dirName: string) => string;
};

export type RunExtractionResult = {
  /** Absolute path to the rendered transcript, for the caller to print. */
  readonly transcriptPath: string;
  /**
   * Absolute path to the generated notes prompt, or `null` when the package
   * predates prompt generation — a finished run whose record marks the step
   * skipped has no prompt.md, and answering from disk must not invent one.
   */
  readonly promptPath: string | null;
  /** Run state as persisted by the final save. */
  readonly record: RunRecord;
};

/**
 * Drive one extraction, recording how far it got.
 *
 * Every step that finishes is written to the store before the next one starts,
 * so a run that dies mid-flight leaves behind an accurate account of itself
 * rather than nothing. Re-running the same video reads that account back:
 * a finished run answers from disk without touching the source, and an
 * unfinished one resumes inside its own directory — raw files the previous
 * run already downloaded are loaded back instead of fetched again, so only
 * the work that never happened costs network.
 *
 * A finished run answers from disk only while it matches the request: a
 * different `--lang` track re-fetches captions, a different notes folder
 * regenerates just the prompt.
 *
 * A record found for this id also settles the collision question: the same
 * video reuses its directory, while a different video whose title slugs to a
 * taken name gets the id appended to its own. On resume the recorded
 * `dirName` is kept even if the title changed upstream — the directory is the
 * run's identity.
 *
 * Track selection is not a step of its own: it belongs to `metadata_fetched`,
 * which is why nothing is saved until a track has been chosen. A record
 * claiming metadata succeeded while `selectedTrack` stayed null would describe
 * a state resume cannot act on.
 */
export async function runExtraction(
  input: string,
  source: ExtractionSourcePort,
  store: StorePort,
  options: RunExtractionOptions = {},
): Promise<RunExtractionResult> {
  const preferredLang = options.preferredLang ?? null;
  const force = options.force ?? false;
  const now = options.now ?? (() => new Date().toISOString());
  const onProgress = options.onProgress ?? (() => {});
  const packageName = options.packageName ?? ((name: string) => name);

  onProgress({ kind: "phase:start", phase: "identify" });
  const identity = await source.identify(input);
  onProgress({ kind: "phase:done", phase: "identify", outcome: "fresh" });
  const previous = await store.findRun(identity.externalId);

  if (previous !== null && !force) {
    const reused = await reuseFinishedRun(previous, source, store, {
      preferredLang,
      promptTarget: packageName(previous.dirName),
      now,
      onProgress,
    });
    if (reused !== null) return reused;
  }

  // Force disowns the previous run entirely, so announcing a resume under it
  // would promise continuity the reset is about to destroy.
  if (previous !== null && !force) {
    onProgress({ kind: "run:resumed", dirName: previous.dirName });
  }

  let workDir: WorkDir;
  let dirName: string;
  let metadata: VideoMetadata;
  let metadataLoaded = false;

  onProgress({ kind: "phase:start", phase: "metadata" });
  if (previous !== null) {
    dirName = previous.dirName;
    workDir = await store.openWorkDir(dirName);
    if (force) {
      await store.resetWorkDir(workDir);
    }
    // After a reset there is nothing to load; otherwise disk beats network.
    const loaded = force ? null : await source.loadMetadata(workDir);
    metadataLoaded = loaded !== null;
    metadata =
      loaded !== null ? loaded.metadata : (await source.fetchMetadata(identity, workDir)).metadata;
  } else {
    // The title lives in the metadata, which yt-dlp writes *into* the package
    // directory — so the directory has to exist under a provisional name first.
    const interimSlug = await unclaimedInterimSlug(store, identity.externalId);
    workDir = await store.openWorkDir(interimSlug);

    ({ metadata } = await source.fetchMetadata(identity, workDir));

    dirName = slugify(metadata.title, identity.externalId);
    if (dirName !== interimSlug) {
      try {
        workDir = await store.renameWorkDir(workDir, dirName);
      } catch (error) {
        // No record has this id, so another video holds the name.
        if (!isVetaError(error) || error.code !== "WORK_DIR_EXISTS") throw error;
        dirName = slugifyWithId(metadata.title, identity.externalId);
        workDir = await store.renameWorkDir(workDir, dirName);
      }
    }
  }
  onProgress({ kind: "phase:done", phase: "metadata", outcome: metadataLoaded ? "cached" : "fresh" });
  // Even cached metadata is news to whoever is watching this run.
  onProgress({
    kind: "video:identified",
    title: metadata.title,
    uploader: metadata.uploader,
    durationSec: metadata.durationSec,
  });

  const { track } = selectTrack(metadata.captionTracks, metadata.originalLanguage, preferredLang);
  onProgress({ kind: "track:selected", language: track.baseLanguage, captionKind: track.kind });

  const startedAt = now();
  let record = createRunRecord({
    externalId: identity.externalId,
    dirName,
    selectedTrack: track.sourceKey,
    // A resumed run keeps its birth date; a forced one disowns the old record.
    createdAt: previous !== null && !force ? previous.createdAt : startedAt,
    updatedAt: startedAt,
    steps: {
      metadata_fetched: "complete",
    },
  });
  await store.saveRun(record);

  // Best effort: the adapter answers with the existing cover on resume and
  // with null on any failure, so the step degrades to skipped instead of
  // failing a run over a missing nicety. The event mirrors that: non-null is
  // reported "fresh" even on resume, because the adapter does not say whether
  // the cover was fetched or found.
  onProgress({ kind: "phase:start", phase: "thumbnail" });
  const thumbnail = await source.fetchThumbnail(metadata, workDir);
  const thumbnailStatus = thumbnail !== null ? "complete" : "skipped";
  onProgress({
    kind: "phase:done",
    phase: "thumbnail",
    outcome: thumbnail !== null ? "fresh" : "skipped",
  });
  record = withStep(record, "thumbnail_downloaded", thumbnailStatus, now());
  await store.saveRun(record);

  onProgress({ kind: "phase:start", phase: "captions" });
  const loadedCaptions = previous !== null && !force ? await source.loadCaptions(track, workDir) : null;
  const document =
    loadedCaptions !== null
      ? loadedCaptions.document
      : (await source.fetchCaptions(identity, track, workDir)).document;
  onProgress({
    kind: "phase:done",
    phase: "captions",
    outcome: loadedCaptions !== null ? "cached" : "fresh",
  });
  record = withStep(record, "captions_downloaded", "complete", now());
  await store.saveRun(record);

  onProgress({ kind: "phase:start", phase: "transcript" });
  const chaptered = assignChapters(document.cues, metadata.chapters);
  const paragraphs = segmentParagraphs(chaptered);
  const markdown = renderTranscript(metadata, paragraphs);
  const artifact = await store.writeArtifact(workDir, TRANSCRIPT_FILE, markdown);
  onProgress({ kind: "phase:done", phase: "transcript", outcome: "fresh" });

  record = withStep(record, "transcript_normalized", "complete", now());
  await store.saveRun(record);

  onProgress({ kind: "phase:start", phase: "prompt" });
  const promptArtifact = await writePrompt(store, workDir, metadata, track, {
    transcriptPath: path.join(workDir, artifact.relPath),
    packageName: packageName(dirName),
    thumbnailPath: thumbnail !== null ? path.join(workDir, thumbnail.file.relPath) : null,
  });
  onProgress({ kind: "phase:done", phase: "prompt", outcome: "fresh" });

  record = withStep(record, "prompt_generated", "complete", now());
  await store.saveRun(record);

  // Composition, not I/O: the caller wants paths it can print.
  return {
    transcriptPath: path.join(workDir, artifact.relPath),
    promptPath: path.join(workDir, promptArtifact.relPath),
    record,
  };
}

/**
 * The provisional directory a new video downloads into before its title is
 * known. Its usual name, the lowercased id, can equal another package's title
 * slug; writing into that package, or renaming it away, would destroy it.
 */
async function unclaimedInterimSlug(store: StorePort, externalId: string): Promise<string> {
  const claimed = new Set((await store.listStoredRecords()).map((record) => record.dirName));
  const candidate = [slugify("", externalId), slugifyWithId("tmp", externalId)].find(
    (name) => !claimed.has(name),
  );
  if (candidate === undefined) {
    throw new VetaError("WORK_DIR_EXISTS", `No free provisional directory for ${externalId}.`);
  }
  return candidate;
}

/**
 * The prompt speaks about the transcript, so it is written in the language
 * of the track that was actually downloaded — not the video's original one.
 */
async function writePrompt(
  store: StorePort,
  workDir: WorkDir,
  metadata: VideoMetadata,
  track: CaptionTrack,
  target: Parameters<typeof buildNotesPrompt>[2],
) {
  return store.writeArtifact(workDir, PROMPT_FILE, buildNotesPrompt(metadata, track.baseLanguage, target));
}

type ReuseContext = {
  readonly preferredLang: string | null;
  readonly promptTarget: string;
  readonly now: () => string;
  readonly onProgress: ProgressListener;
};

/** Answer a finished run from disk, or null to fall through to the full resume. */
async function reuseFinishedRun(
  previous: RunRecord,
  source: ExtractionSourcePort,
  store: StorePort,
  context: ReuseContext,
): Promise<RunExtractionResult | null> {
  if (firstIncompleteStep(previous) !== null) return null;
  const workDir = await store.openWorkDir(previous.dirName);
  // Finished on paper but the transcript is gone: rebuild.
  if ((await store.readArtifact(workDir, TRANSCRIPT_FILE)) === null) return null;
  const transcriptPath = path.join(workDir, TRANSCRIPT_FILE);

  let loaded: VideoMetadata | null | undefined;
  const metadata = async (): Promise<VideoMetadata | null> => {
    if (loaded === undefined) loaded = (await source.loadMetadata(workDir))?.metadata ?? null;
    return loaded;
  };

  let requestedTrack: CaptionTrack | null = null;
  if (context.preferredLang !== null) {
    const known = await metadata();
    if (known === null) return null;
    ({ track: requestedTrack } = selectTrack(known.captionTracks, known.originalLanguage, context.preferredLang));
  }

  const storedPrompt = await store.readArtifact(workDir, PROMPT_FILE);
  const record = reopenStaleSteps(
    previous,
    { selectedTrack: requestedTrack?.sourceKey ?? null, promptTarget: context.promptTarget },
    storedPrompt === null ? null : promptNotesFolder(new TextDecoder().decode(storedPrompt)),
  );

  const next = firstIncompleteStep(record);
  if (next === null) {
    // A package written before prompt generation existed has no prompt.md
    // (its record marks the step skipped). Answering from disk reports what
    // is actually there instead of rebuilding a finished run.
    context.onProgress({ kind: "run:answered-from-disk", dirName: record.dirName });
    return {
      transcriptPath,
      promptPath: storedPrompt !== null ? path.join(workDir, PROMPT_FILE) : null,
      record,
    };
  }
  if (next !== "prompt_generated") return null;

  const known = await metadata();
  const track = known?.captionTracks.find((t) => t.sourceKey === record.selectedTrack);
  if (known === null || track === undefined) return null;

  // Pending on disk first, so a prompt write that fails midway is redone next time.
  await store.saveRun(record);
  context.onProgress({ kind: "run:resumed", dirName: record.dirName });
  context.onProgress({ kind: "phase:start", phase: "prompt" });
  const thumbnail = await source.loadThumbnail(workDir);
  const promptArtifact = await writePrompt(store, workDir, known, track, {
    transcriptPath,
    packageName: context.promptTarget,
    thumbnailPath: thumbnail !== null ? path.join(workDir, thumbnail.file.relPath) : null,
  });
  context.onProgress({ kind: "phase:done", phase: "prompt", outcome: "fresh" });

  const finished = withStep(record, "prompt_generated", "complete", context.now());
  await store.saveRun(finished);
  return { transcriptPath, promptPath: path.join(workDir, promptArtifact.relPath), record: finished };
}
