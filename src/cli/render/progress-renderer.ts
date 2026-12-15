import type { CaptionKind } from "../../domain/video/metadata.ts";
import type { PhaseOutcome, ProgressListener, ProgressPhase } from "../../pipeline/progress.ts";
import { stripControlChars } from "./terminal-text.ts";

/**
 * The stream is a parameter rather than `process.stderr` so a test can hand in
 * a capture; `isTTY` rides along because that is where Node declares it.
 */
export type ProgressStream = {
  write(chunk: string): unknown;
  readonly isTTY?: boolean;
};

/**
 * The spinner's clock, injectable for the same reason the pipeline takes
 * `now`: the repo's testing rule (docs/06) forbids faking global timers, so
 * a test hands in its own timer and ticks it by hand instead.
 */
export type SpinnerTimer = {
  set(tick: () => void, intervalMs: number): unknown;
  clear(handle: unknown): void;
};

const GLOBAL_TIMER: SpinnerTimer = {
  set: (tick, intervalMs) => setInterval(tick, intervalMs),
  clear: (handle) => clearInterval(handle as NodeJS.Timeout),
};

export type ProgressRendererOptions = {
  /** Overrides the stream's own `isTTY`; absent both, plain mode wins. */
  readonly isTTY?: boolean;
  readonly intervalMs?: number;
  /**
   * Defaults to the resolved `isTTY`. Only ever honoured in TTY mode: the
   * plain dialect stays byte-identical whatever this says, so logs and pipes
   * never see an escape code.
   */
  readonly useColor?: boolean;
  /** Defaults to the real `setInterval` pair. */
  readonly timer?: SpinnerTimer;
};

export type ProgressRenderer = {
  readonly onEvent: ProgressListener;
  /** Stop animating and leave the cursor on a clean line. Idempotent. */
  finish(): void;
  /** Cross out whatever phase was in flight; the error line comes after. */
  fail(): void;
};

const LABELS: Record<ProgressPhase, string> = {
  identify: "Resolving video",
  metadata: "Fetching metadata",
  thumbnail: "Downloading thumbnail",
  captions: "Downloading captions",
  transcript: "Building transcript",
  prompt: "Generating notes prompt",
};

const FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"] as const;

/** Carriage return plus erase-to-end: redraw in place without flicker. */
const CLEAR_LINE = "\r\x1b[K";

/**
 * `H:MM:SS` past the hour, `M:SS` below it. Seconds are always padded;
 * minutes only when an hour precedes them, so `0:47` stays `0:47`.
 */
function formatDuration(totalSec: number): string {
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = Math.floor(totalSec % 60);
  const ss = String(seconds).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${ss}` : `${minutes}:${ss}`;
}

const DEFAULT_INTERVAL_MS = 80;

/**
 * Turn pipeline progress events into stderr feedback.
 *
 * Two dialects, chosen once at creation: a TTY gets an animated spinner that
 * redraws a single line, while a pipe or CI log gets plain start/done lines —
 * start lines included, because when a run hangs in CI the last `->` line is
 * the only clue to where. All output belongs on stderr; stdout carries the
 * one-line path contract and nothing else.
 *
 * The spinner interval is cleared the moment no phase is live, not merely on
 * `finish()`: a timer left ticking would keep the event loop alive and hold
 * the process open after the run already ended.
 */
export function createProgressRenderer(
  stream: ProgressStream,
  options: ProgressRendererOptions = {},
): ProgressRenderer {
  const isTTY = options.isTTY ?? stream.isTTY ?? false;
  const intervalMs = options.intervalMs ?? DEFAULT_INTERVAL_MS;
  const useColor = isTTY && (options.useColor ?? true);
  const spinnerTimer = options.timer ?? GLOBAL_TIMER;

  // Every painted fragment carries its own reset, so no SGR ever stays open
  // across a `\n` or a `\r` redraw — a half-reset line would bleed color into
  // whatever the terminal prints next.
  const paint = (code: number, text: string): string =>
    useColor ? `\x1b[${code}m${text}\x1b[0m` : text;

  let livePhase: ProgressPhase | null = null;
  let frame = 0;
  // Wrapped so "no interval live" stays distinguishable even from a timer
  // whose `set` legitimately returns null or undefined as its handle.
  let timer: { readonly handle: unknown } | null = null;
  // The track announcement arrives before the captions phase even starts, but
  // it belongs on the captions done line — held here until that line prints.
  let pendingTrack: { readonly language: string; readonly captionKind: CaptionKind } | null = null;
  // Set by `playlist:member-start`, cleared by `playlist:member-done`: every
  // inner phase event borrows this prefix so a playlist run reads as "whose
  // turn is it" without the phase events themselves knowing about playlists.
  let memberPrefix: string | null = null;

  const phaseLabel = (phase: ProgressPhase): string => `${memberPrefix ?? ""}${LABELS[phase]}`;

  const stopSpinner = (): void => {
    if (timer !== null) {
      spinnerTimer.clear(timer.handle);
      timer = null;
    }
  };

  const writeLine = (text: string): void => {
    stream.write(isTTY ? `${CLEAR_LINE}${text}\n` : `${text}\n`);
  };

  const doneLine = (phase: ProgressPhase, outcome: PhaseOutcome): string => {
    const label = phaseLabel(phase);
    const check = isTTY ? paint(32, "✓") : "ok";
    switch (outcome) {
      case "fresh":
        return `${check} ${label}`;
      case "cached":
        return `${check} ${label} ${paint(2, "(already on disk)")}`;
      case "skipped":
        return paint(2, `${isTTY ? "-" : "--"} ${label} (skipped)`);
    }
  };

  /** The captions done line names what was downloaded, if a track was announced. */
  const trackSuffix = (): string => {
    if (pendingTrack === null) {
      return "";
    }
    const kind = pendingTrack.captionKind === "asr" ? "auto-generated" : "manual";
    const suffix = ` ${paint(2, `(${stripControlChars(pendingTrack.language)}, ${kind})`)}`;
    pendingTrack = null;
    return suffix;
  };

  const onEvent: ProgressListener = (event) => {
    switch (event.kind) {
      case "phase:start": {
        if (!isTTY) {
          stream.write(`-> ${phaseLabel(event.phase)}\n`);
          return;
        }
        livePhase = event.phase;
        frame = 0;
        stream.write(`${CLEAR_LINE}${paint(36, FRAMES[0])} ${phaseLabel(event.phase)}`);
        stopSpinner();
        timer = {
          handle: spinnerTimer.set(() => {
            frame = (frame + 1) % FRAMES.length;
            stream.write(`${CLEAR_LINE}${paint(36, FRAMES[frame]!)} ${phaseLabel(event.phase)}`);
          }, intervalMs),
        };
        return;
      }
      case "phase:done": {
        livePhase = null;
        stopSpinner();
        writeLine(
          event.phase === "captions"
            ? `${doneLine(event.phase, event.outcome)}${trackSuffix()}`
            : doneLine(event.phase, event.outcome),
        );
        return;
      }
      // One indented line of identity under the metadata check: the title in
      // the terminal's own color, the incidentals dimmed behind it.
      case "video:identified": {
        const duration = formatDuration(event.durationSec);
        const tail =
          event.uploader !== null
            ? ` — ${stripControlChars(event.uploader)} · ${duration}`
            : ` · ${duration}`;
        writeLine(`  ${stripControlChars(event.title)}${paint(2, tail)}`);
        return;
      }
      // Nothing to draw yet — the selection reads best on the captions line.
      case "track:selected": {
        pendingTrack = { language: event.language, captionKind: event.captionKind };
        return;
      }
      // The directory name is what the user acts on; bold makes it the one
      // thing the eye lands on in either line.
      case "run:resumed": {
        writeLine(`Resuming ${paint(1, stripControlChars(event.dirName))}`);
        return;
      }
      case "run:answered-from-disk": {
        writeLine(`Already extracted: ${paint(1, stripControlChars(event.dirName))}`);
        return;
      }
      case "playlist:identified": {
        writeLine(
          `Playlist: ${stripControlChars(event.title)} — ${event.selectedCount}/${event.totalCount} member(s)`,
        );
        return;
      }
      case "playlist:member-start": {
        const title = event.title !== null ? stripControlChars(event.title) : `position ${event.position}`;
        memberPrefix = `[${event.index}/${event.total}] ${title}: `;
        writeLine(`[${event.index}/${event.total}] ${title}`);
        return;
      }
      case "playlist:member-done": {
        // A member that throws mid-phase never sends phase:done; the line
        // below clears the spinner, so only the timer and state need dropping.
        stopSpinner();
        livePhase = null;
        const outcome = event.outcome === "extracted" ? "done" : event.outcome;
        const detail = event.errorMessage !== null ? `: ${stripControlChars(event.errorMessage)}` : "";
        writeLine(`${memberPrefix ?? ""}${outcome}${detail}`);
        memberPrefix = null;
        return;
      }
      case "playlist:summary": {
        stopSpinner();
        livePhase = null;
        writeLine(
          `Playlist finished: ${event.extracted} extracted, ${event.failed} failed, ${event.unavailable} unavailable`,
        );
        return;
      }
    }
  };

  return {
    onEvent,
    finish(): void {
      stopSpinner();
      if (isTTY && livePhase !== null) {
        stream.write(CLEAR_LINE);
      }
      livePhase = null;
    },
    fail(): void {
      stopSpinner();
      // In plain mode the trailing `->` line already names the failed phase;
      // repeating it would only push the actual error message further away.
      if (isTTY && livePhase !== null) {
        stream.write(`${CLEAR_LINE}${paint(31, "✗")} ${phaseLabel(livePhase)}\n`);
      }
      livePhase = null;
    },
  };
}
