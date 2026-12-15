/** Shared constants of the yt-dlp adapter. */

export const SOURCE_ID = "yt-dlp";

export const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * Real YouTube playlist ids start with a letter or digit, which also rejects
 * anything shaped like a CLI flag (`--exec`) or a path.
 */
export const PLAYLIST_ID = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

/** Watch Later and Liked videos resolve to a playlist page but are not supported. */
export const REJECTED_LIST_IDS = new Set(["WL", "LL"]);

/** YouTube "mix" (auto-generated radio) ids start with this prefix. */
export const MIX_PREFIX = "RD";

/** yt-dlp's placeholder titles for a member it could not resolve. */
export const UNAVAILABLE_TITLE = /^\[(private|deleted) video\]$/i;

/** execFile's 1 MiB default overflows on a large playlist listing. */
export const LISTING_MAX_BUFFER = 64 * 1024 * 1024;

/** Caption keys become yt-dlp arguments and file names. */
export const SAFE_SOURCE_KEY = /^[A-Za-z0-9_-]+$/;

/** The only caption format veta fetches (`--sub-format json3`). */
export const CAPTION_FORMAT = "json3";

/** yt-dlp's chat-replay stream, listed under `subtitles` for stream VODs. */
export const LIVE_CHAT_KEY = "live_chat";

export const INFO_REL_PATH = "raw/info.json";

/** The cover keeps the source's extension, the same shape the store's reset knows. */
export const COVER_NAME = /^cover\.[a-z0-9]+$/i;

/** What `--write-thumbnail` leaves under the `raw/source` output stem. */
export const PRODUCED_THUMBNAIL = /^source\.[a-z0-9]+$/i;
