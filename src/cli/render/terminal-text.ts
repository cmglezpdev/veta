/** C0 controls except tab and newline, DEL, and C1 controls. */
const CONTROL_CHARS = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g;

/** Remove terminal control characters from untrusted text before writing it. */
export function stripControlChars(text: string): string {
  return text.replace(CONTROL_CHARS, "");
}
