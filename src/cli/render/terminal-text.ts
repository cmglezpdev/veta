/**
 * C0 controls (minus tab and newline), DEL, and the C1 range. Titles, uploader
 * names and yt-dlp's stderr come from the network; an ESC or CSI byte in one of
 * them would let that text move the cursor or recolour the terminal.
 */
const CONTROL_CHARS = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g;

/** Remove terminal control characters from untrusted text before writing it. */
export function stripControlChars(text: string): string {
  return text.replace(CONTROL_CHARS, "");
}
