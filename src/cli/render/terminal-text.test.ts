import { describe, expect, it } from "vitest";
import { stripControlChars } from "./terminal-text.ts";

describe("stripControlChars", () => {
  it("removes ESC, CSI, BEL and DEL but keeps tabs, newlines and unicode", () => {
    expect(stripControlChars("a\u001b[2Jb\u009bc\u0007d\u007fe")).toBe("a[2Jbcde");
    expect(stripControlChars("tab\tnew\nline — café ’")).toBe("tab\tnew\nline — café ’");
  });
});
